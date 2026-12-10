import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import type { Order, OrderItem, OrderWithItems } from "../../../domain/order/order";
import type {
  AdminOrderListQuery,
  NewOrder,
  NewOrderItem,
  OrderListRow,
  OrderPatch,
  OrderRepository,
} from "../../../domain/order/order.repository";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { offsetOf, type PageQuery, type Paginated } from "../../../domain/shared/pagination";
import { auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import { orderItems, orders } from "../schema";

type OrderRow = typeof orders.$inferSelect;
type ItemRow = typeof orderItems.$inferSelect;

function toOrder(row: OrderRow): Order {
  const { deletedAt: _deletedAt, deletedBy: _deletedBy, ...rest } = row;
  return rest;
}

function toItem(row: ItemRow): OrderItem {
  return {
    id: row.id,
    orderId: row.orderId,
    variantId: row.variantId,
    sku: row.sku,
    productName: row.productName,
    colorName: row.colorName,
    unitPrice: row.unitPrice,
    quantity: row.quantity,
    lineTotal: row.lineTotal,
    isPacked: row.isPacked,
    unitCost: row.unitCost,
  };
}

export class DrizzleOrderRepository implements OrderRepository {
  constructor(private readonly db: DbExecutor) {}

  private async withItems(row: OrderRow | undefined): Promise<OrderWithItems | null> {
    if (!row) return null;
    const items = await this.db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.orderId, row.id), notDeleted(orderItems)))
      .orderBy(asc(orderItems.sku));
    return { ...toOrder(row), items: items.map(toItem) };
  }

  async create(order: NewOrder, items: NewOrderItem[], actor: Actor) {
    const audit = auditInsert(actor);
    const [row] = await this.db
      .insert(orders)
      .values({ ...order, ...audit })
      .returning();
    if (!row) throw new Error("insert order returned no row");
    await this.db.insert(orderItems).values(items.map((item) => ({ ...item, ...audit })));
    const created = await this.withItems(row);
    if (!created) throw new Error("order missing after create");
    return created;
  }

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.id, id), notDeleted(orders)))
      .limit(1);
    return this.withItems(row);
  }

  async findByInvoice(invoiceNumber: string) {
    const [row] = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.invoiceNumber, invoiceNumber), notDeleted(orders)))
      .limit(1);
    return this.withItems(row);
  }

  async findByInvoiceForUpdate(invoiceNumber: string) {
    const [row] = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.invoiceNumber, invoiceNumber), notDeleted(orders)))
      .limit(1)
      .for("update");
    return this.withItems(row);
  }

  async findByIdForUpdate(id: string) {
    const [row] = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.id, id), notDeleted(orders)))
      .limit(1)
      .for("update");
    return this.withItems(row);
  }

  private async rowsWithCounts(rows: OrderRow[]): Promise<OrderListRow[]> {
    if (rows.length === 0) return [];
    const counts = await this.db
      .select({
        orderId: orderItems.orderId,
        count: sql<number>`cast(coalesce(sum(${orderItems.quantity}), 0) as integer)`.mapWith(
          Number,
        ),
      })
      .from(orderItems)
      .where(
        and(
          inArray(
            orderItems.orderId,
            rows.map((r) => r.id),
          ),
          notDeleted(orderItems),
        ),
      )
      .groupBy(orderItems.orderId);
    const byOrder = new Map(counts.map((c) => [c.orderId, c.count]));
    return rows.map((row) => ({ order: toOrder(row), itemCount: byOrder.get(row.id) ?? 0 }));
  }

  async listForAdmin(query: AdminOrderListQuery): Promise<Paginated<OrderListRow>> {
    const pattern = query.search ? `%${escapeLike(query.search)}%` : undefined;
    const where = and(
      notDeleted(orders),
      query.status ? eq(orders.status, query.status) : undefined,
      query.paymentStatus ? eq(orders.paymentStatus, query.paymentStatus) : undefined,
      query.dateFrom ? gte(orders.orderDate, query.dateFrom) : undefined,
      query.dateTo ? lte(orders.orderDate, query.dateTo) : undefined,
      pattern
        ? or(
            ilike(orders.invoiceNumber, pattern),
            ilike(orders.buyerName, pattern),
            ilike(orders.buyerEmail, pattern),
          )
        : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(orders)
        .where(where)
        .orderBy(desc(orders.orderDate), desc(orders.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(orders).where(where),
    ]);
    return {
      items: await this.rowsWithCounts(rows),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async listByUser(userId: string, query: PageQuery): Promise<Paginated<OrderListRow>> {
    const where = and(eq(orders.userId, userId), notDeleted(orders));
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(orders)
        .where(where)
        .orderBy(desc(orders.orderDate), desc(orders.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(orders).where(where),
    ]);
    return {
      items: await this.rowsWithCounts(rows),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async listByCustomer(customerId: string, query: PageQuery): Promise<Paginated<OrderListRow>> {
    const where = and(eq(orders.customerId, customerId), notDeleted(orders));
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(orders)
        .where(where)
        .orderBy(desc(orders.orderDate), desc(orders.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(orders).where(where),
    ]);
    return {
      items: await this.rowsWithCounts(rows),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async update(id: string, patch: OrderPatch, actor: Actor) {
    const [row] = await this.db
      .update(orders)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(orders.id, id), notDeleted(orders)))
      .returning();
    if (!row) throw new NotFoundError("order not found");
    return toOrder(row);
  }
}
