import type { Order, OrderItem, OrderWithItems } from "../../src/domain/order/order";
import type {
  AdminOrderListQuery,
  InvoiceSequenceRepository,
  NewOrder,
  NewOrderItem,
  OrderListRow,
  OrderPatch,
  OrderRepository,
} from "../../src/domain/order/order.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { offsetOf, type PageQuery, type Paginated } from "../../src/domain/shared/pagination";

interface StoredOrder extends Order {
  items: OrderItem[];
  createdByActor: string;
}

/** Order dan sekuens invoice in-memory. `locked` mencatat pemanggilan *ForUpdate untuk assertion. */
export class InMemoryOrderRepository implements OrderRepository {
  readonly orders: StoredOrder[] = [];
  readonly locked: string[] = [];
  private tick = Date.parse("2026-12-01T00:00:00.000Z");

  private now(): Date {
    this.tick += 1;
    return new Date(this.tick);
  }

  private view(row: StoredOrder | undefined): OrderWithItems | null {
    if (!row) return null;
    const { createdByActor: _c, ...rest } = row;
    return { ...rest, items: [...row.items] };
  }

  async create(order: NewOrder, items: NewOrderItem[], actor: Actor) {
    const by = actorToAuditString(actor);
    const at = this.now();
    const row: StoredOrder = {
      ...order,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
      items: [...items],
      createdByActor: by,
    };
    this.orders.push(row);
    const created = this.view(row);
    if (!created) throw new Error("order missing");
    return created;
  }

  async findById(id: string) {
    return this.view(this.orders.find((o) => o.id === id));
  }

  async findByInvoice(invoiceNumber: string) {
    return this.view(this.orders.find((o) => o.invoiceNumber === invoiceNumber));
  }

  async findByInvoiceForUpdate(invoiceNumber: string) {
    this.locked.push(invoiceNumber);
    return this.findByInvoice(invoiceNumber);
  }

  async findByIdForUpdate(id: string) {
    this.locked.push(id);
    return this.findById(id);
  }

  private rows(list: StoredOrder[], query: PageQuery): Paginated<OrderListRow> {
    const sorted = [...list].sort(
      (a, b) => b.orderDate.getTime() - a.orderDate.getTime() || b.id.localeCompare(a.id),
    );
    return {
      items: sorted.slice(offsetOf(query), offsetOf(query) + query.limit).map((row) => {
        const { items, createdByActor: _c, ...order } = row;
        return { order, itemCount: items.reduce((sum, item) => sum + item.quantity, 0) };
      }),
      total: sorted.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async listForAdmin(query: AdminOrderListQuery) {
    const search = query.search?.toLowerCase();
    return this.rows(
      this.orders
        .filter((o) => !query.status || o.status === query.status)
        .filter((o) => !query.paymentStatus || o.paymentStatus === query.paymentStatus)
        .filter((o) => !query.dateFrom || o.orderDate >= query.dateFrom)
        .filter((o) => !query.dateTo || o.orderDate <= query.dateTo)
        .filter(
          (o) =>
            !search ||
            [o.invoiceNumber, o.buyerName, o.buyerEmail].some((v) =>
              v?.toLowerCase().includes(search),
            ),
        ),
      query,
    );
  }

  async listByUser(userId: string, query: PageQuery) {
    return this.rows(
      this.orders.filter((o) => o.userId === userId),
      query,
    );
  }

  async listByCustomer(customerId: string, query: PageQuery) {
    return this.rows(
      this.orders.filter((o) => o.customerId === customerId),
      query,
    );
  }

  async update(id: string, patch: OrderPatch, actor: Actor) {
    const row = this.orders.find((o) => o.id === id);
    if (!row) throw new Error("order not found");
    Object.assign(row, patch);
    row.updatedBy = actorToAuditString(actor);
    row.updatedAt = this.now();
    const { items: _i, createdByActor: _c, ...order } = row;
    return order;
  }
}

export class InMemoryInvoiceSequenceRepository implements InvoiceSequenceRepository {
  private readonly counters = new Map<string, number>();

  async next(prefix: string, period: string, _actor: Actor) {
    const key = `${prefix}:${period}`;
    const value = (this.counters.get(key) ?? 0) + 1;
    this.counters.set(key, value);
    return value;
  }
}
