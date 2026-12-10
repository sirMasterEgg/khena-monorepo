import type {
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseOrderWithItems,
} from "../../src/domain/purchasing/purchase-order";
import type {
  NewPurchaseOrder,
  NewPurchaseOrderItem,
  PurchaseOrderListQuery,
  PurchaseOrderPatch,
  PurchaseOrderRepository,
} from "../../src/domain/purchasing/purchase-order.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { offsetOf } from "../../src/domain/shared/pagination";
import type { InMemoryCatalogStore } from "./in-memory-catalog-store";
import type { InMemorySupplierRepository } from "./in-memory-supplier.repository";

interface StoredItem extends NewPurchaseOrderItem {
  purchaseOrderId: string;
  deletedBy: string | null;
}

interface StoredPurchaseOrder extends NewPurchaseOrder {
  receivedAt: Date | null;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
  deletedBy: string | null;
}

export class InMemoryPurchaseOrderRepository implements PurchaseOrderRepository {
  readonly rows: StoredPurchaseOrder[] = [];
  readonly items: StoredItem[] = [];
  /** Id PO yang pernah dikunci lewat lockById (untuk assertion). */
  readonly locked: string[] = [];
  private tick = Date.parse("2026-12-01T00:00:00.000Z");

  constructor(
    private readonly catalog: InMemoryCatalogStore,
    private readonly suppliers: InMemorySupplierRepository,
  ) {}

  private now() {
    this.tick += 1;
    return new Date(this.tick);
  }

  private active() {
    return this.rows.filter((r) => r.deletedBy === null);
  }

  private order(row: StoredPurchaseOrder): PurchaseOrder {
    const supplier = this.suppliers.rows.find((s) => s.id === row.supplierId);
    return {
      id: row.id,
      supplierId: row.supplierId,
      supplierName: supplier?.name ?? "",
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

  private itemsOf(id: string): PurchaseOrderItem[] {
    return this.items
      .filter((i) => i.purchaseOrderId === id && i.deletedBy === null)
      .map((i) => {
        const variant = this.catalog.variants.find((v) => v.id === i.variantId);
        const product = this.catalog.products.find((p) => p.id === variant?.productId);
        const color = this.catalog.colors.find((c) => c.id === variant?.colorId);
        return {
          id: i.id,
          purchaseOrderId: i.purchaseOrderId,
          variantId: i.variantId,
          sku: variant?.sku ?? "",
          productName: product?.name ?? "",
          colorName: color?.name ?? null,
          quantity: i.quantity,
          unitCost: i.unitCost,
        };
      });
  }

  private full(row: StoredPurchaseOrder | undefined): PurchaseOrderWithItems | null {
    return row ? { ...this.order(row), items: this.itemsOf(row.id) } : null;
  }

  async create(order: NewPurchaseOrder, items: NewPurchaseOrderItem[], actor: Actor) {
    const by = actorToAuditString(actor);
    const at = this.now();
    const row: StoredPurchaseOrder = {
      ...order,
      receivedAt: null,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
      deletedBy: null,
    };
    this.rows.push(row);
    for (const item of items) {
      this.items.push({ ...item, purchaseOrderId: order.id, deletedBy: null });
    }
    const created = this.full(row);
    if (!created) throw new Error("purchase order missing");
    return created;
  }

  async findById(id: string) {
    return this.full(this.active().find((r) => r.id === id));
  }

  async lockById(id: string) {
    this.locked.push(id);
    return this.findById(id);
  }

  async update(id: string, patch: PurchaseOrderPatch, actor: Actor) {
    const row = this.active().find((r) => r.id === id);
    if (!row) return;
    Object.assign(row, patch, { updatedAt: this.now(), updatedBy: actorToAuditString(actor) });
  }

  async replaceItems(id: string, items: NewPurchaseOrderItem[], actor: Actor) {
    const by = actorToAuditString(actor);
    for (const item of this.items) {
      if (item.purchaseOrderId === id && item.deletedBy === null) item.deletedBy = by;
    }
    for (const item of items) this.items.push({ ...item, purchaseOrderId: id, deletedBy: null });
  }

  async softDelete(id: string, actor: Actor) {
    const by = actorToAuditString(actor);
    for (const item of this.items) {
      if (item.purchaseOrderId === id && item.deletedBy === null) item.deletedBy = by;
    }
    const row = this.active().find((r) => r.id === id);
    if (row) row.deletedBy = by;
  }

  async list(query: PurchaseOrderListQuery) {
    const search = query.search?.toLowerCase();
    const all = this.active()
      .map((row) => ({ ...this.order(row), totalItems: this.itemsOf(row.id).length }))
      .filter(
        (o) =>
          (!query.status || o.status === query.status) &&
          (!search ||
            o.invoiceNumber.toLowerCase().includes(search) ||
            o.supplierName.toLowerCase().includes(search)),
      )
      .sort(
        (a, b) =>
          b.orderDate.localeCompare(a.orderDate) || b.createdAt.getTime() - a.createdAt.getTime(),
      );
    return {
      items: all.slice(offsetOf(query), offsetOf(query) + query.limit),
      total: all.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async stats() {
    const ordered = this.active().filter((r) => r.status === "ordered");
    return {
      onOrder: ordered.length,
      onOrderValue: ordered.reduce((sum, r) => sum + r.totalAmount, 0),
    };
  }

  async countBySupplier(supplierId: string) {
    return this.active().filter((r) => r.supplierId === supplierId).length;
  }
}
