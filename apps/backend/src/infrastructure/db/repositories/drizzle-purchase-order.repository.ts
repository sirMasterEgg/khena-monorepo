import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import type { PurchaseOrder, PurchaseOrderItem } from "../../../domain/purchasing/purchase-order";
import type {
  NewPurchaseOrder,
  NewPurchaseOrderItem,
  PurchaseOrderListQuery,
  PurchaseOrderListRow,
  PurchaseOrderPatch,
  PurchaseOrderRepository,
} from "../../../domain/purchasing/purchase-order.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import {
  colors,
  products,
  productVariants,
  purchaseOrderItems,
  purchaseOrders,
  suppliers,
} from "../schema";

function toOrder(row: typeof purchaseOrders.$inferSelect, supplierName: string): PurchaseOrder {
  return {
    id: row.id,
    supplierId: row.supplierId,
    supplierName,
    invoiceNumber: row.invoiceNumber,
    orderDate: row.orderDate,
    expectedDeliveryDate: row.expectedDeliveryDate,
    totalAmount: row.totalAmount,
    note: row.note,
    status: row.status,
    receivedAt: row.receivedAt,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

export class DrizzlePurchaseOrderRepository implements PurchaseOrderRepository {
  constructor(private readonly db: DbExecutor) {}

  private async items(purchaseOrderId: string): Promise<PurchaseOrderItem[]> {
    const rows = await this.db
      .select({
        id: purchaseOrderItems.id,
        purchaseOrderId: purchaseOrderItems.purchaseOrderId,
        variantId: purchaseOrderItems.variantId,
        sku: productVariants.sku,
        productName: products.name,
        colorName: colors.name,
        quantity: purchaseOrderItems.quantity,
        unitCost: purchaseOrderItems.unitCost,
      })
      .from(purchaseOrderItems)
      .innerJoin(productVariants, eq(productVariants.id, purchaseOrderItems.variantId))
      .innerJoin(products, eq(products.id, productVariants.productId))
      .leftJoin(colors, eq(colors.id, productVariants.colorId))
      .where(
        and(
          eq(purchaseOrderItems.purchaseOrderId, purchaseOrderId),
          notDeleted(purchaseOrderItems),
        ),
      )
      .orderBy(purchaseOrderItems.createdAt, purchaseOrderItems.id);
    return rows;
  }

  private async load(id: string, lock: boolean) {
    const query = this.db
      .select({ order: purchaseOrders, supplierName: suppliers.name })
      .from(purchaseOrders)
      .innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
      .where(and(eq(purchaseOrders.id, id), notDeleted(purchaseOrders)))
      .limit(1);
    // Kunci hanya baris PO (bukan supplier) supaya PO lain milik supplier yang sama tidak menunggu.
    const [row] = lock ? await query.for("update", { of: purchaseOrders }) : await query;
    if (!row) return null;
    return { ...toOrder(row.order, row.supplierName), items: await this.items(id) };
  }

  findById(id: string) {
    return this.load(id, false);
  }

  lockById(id: string) {
    return this.load(id, true);
  }

  async create(order: NewPurchaseOrder, items: NewPurchaseOrderItem[], actor: Actor) {
    await this.db.insert(purchaseOrders).values({ ...order, ...auditInsert(actor) });
    await this.insertItems(order.id, items, actor);
    const created = await this.load(order.id, false);
    if (!created) throw new Error("insert purchase order returned no row");
    return created;
  }

  private async insertItems(purchaseOrderId: string, items: NewPurchaseOrderItem[], actor: Actor) {
    if (items.length === 0) return;
    await this.db
      .insert(purchaseOrderItems)
      .values(items.map((item) => ({ ...item, purchaseOrderId, ...auditInsert(actor) })));
  }

  async update(id: string, patch: PurchaseOrderPatch, actor: Actor) {
    await this.db
      .update(purchaseOrders)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(purchaseOrders.id, id), notDeleted(purchaseOrders)));
  }

  async replaceItems(id: string, items: NewPurchaseOrderItem[], actor: Actor) {
    await this.db
      .update(purchaseOrderItems)
      .set(auditDelete(actor))
      .where(and(eq(purchaseOrderItems.purchaseOrderId, id), notDeleted(purchaseOrderItems)));
    await this.insertItems(id, items, actor);
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(purchaseOrderItems)
      .set(auditDelete(actor))
      .where(and(eq(purchaseOrderItems.purchaseOrderId, id), notDeleted(purchaseOrderItems)));
    await this.db
      .update(purchaseOrders)
      .set(auditDelete(actor))
      .where(and(eq(purchaseOrders.id, id), notDeleted(purchaseOrders)));
  }

  async list(query: PurchaseOrderListQuery): Promise<Paginated<PurchaseOrderListRow>> {
    const pattern = query.search ? `%${escapeLike(query.search)}%` : null;
    const where = and(
      notDeleted(purchaseOrders),
      query.status ? eq(purchaseOrders.status, query.status) : undefined,
      pattern
        ? or(ilike(purchaseOrders.invoiceNumber, pattern), ilike(suppliers.name, pattern))
        : undefined,
    );
    const totalItems = sql<number>`cast((
      select count(*) from ${purchaseOrderItems}
      where ${purchaseOrderItems.purchaseOrderId} = ${purchaseOrders.id}
        and ${purchaseOrderItems.deletedAt} is null
    ) as integer)`;
    const [rows, [counted]] = await Promise.all([
      this.db
        .select({ order: purchaseOrders, supplierName: suppliers.name, totalItems })
        .from(purchaseOrders)
        .innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
        .where(where)
        .orderBy(
          desc(purchaseOrders.orderDate),
          desc(purchaseOrders.createdAt),
          desc(purchaseOrders.id),
        )
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db
        .select({ total: countAll })
        .from(purchaseOrders)
        .innerJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
        .where(where),
    ]);
    return {
      items: rows.map((row) => ({
        ...toOrder(row.order, row.supplierName),
        totalItems: row.totalItems,
      })),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async stats() {
    const [row] = await this.db
      .select({
        onOrder: sql<number>`cast(count(*) filter (where ${purchaseOrders.status} = 'ordered') as integer)`,
        onOrderValue: sql<
          string | null
        >`sum(${purchaseOrders.totalAmount}) filter (where ${purchaseOrders.status} = 'ordered')`,
      })
      .from(purchaseOrders)
      .where(notDeleted(purchaseOrders));
    return { onOrder: row?.onOrder ?? 0, onOrderValue: Number(row?.onOrderValue ?? 0) };
  }

  async countBySupplier(supplierId: string) {
    const [row] = await this.db
      .select({ total: countAll })
      .from(purchaseOrders)
      .where(and(eq(purchaseOrders.supplierId, supplierId), notDeleted(purchaseOrders)));
    return row?.total ?? 0;
  }
}
