import { ORDER_STATUSES, type OrderStatus } from "@khena/shared";
import type { Order, OrderItem, OrderWithItems } from "../../src/domain/order/order";
import type {
  AdminOrderListQuery,
  DeliveryFilter,
  InvoiceSequenceRepository,
  MarketplaceStatsRow,
  NewOrder,
  NewOrderItem,
  OrderItemPatch,
  OrderListRow,
  OrderPatch,
  OrderRepository,
  OrderStatsRow,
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

  private rows(
    list: StoredOrder[],
    query: PageQuery,
    sort: "newest" | "oldest" | "total" = "newest",
  ): Paginated<OrderListRow> {
    const sorted = [...list].sort((a, b) =>
      sort === "oldest"
        ? a.orderDate.getTime() - b.orderDate.getTime() || a.id.localeCompare(b.id)
        : sort === "total"
          ? b.total - a.total || b.id.localeCompare(a.id)
          : b.orderDate.getTime() - a.orderDate.getTime() || b.id.localeCompare(a.id),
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
        .filter((o) => !query.statuses || query.statuses.includes(o.status))
        .filter((o) => !query.channel || o.channel === query.channel)
        .filter((o) => !query.marketplaceName || o.marketplaceName === query.marketplaceName)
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
      query.sort,
    );
  }

  async findByIds(ids: string[]) {
    return ids.flatMap((id) => {
      const found = this.view(this.orders.find((o) => o.id === id));
      return found ? [found] : [];
    });
  }

  async stats(): Promise<OrderStatsRow> {
    const countsByStatus = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as Record<
      OrderStatus,
      number
    >;
    for (const o of this.orders) countsByStatus[o.status] += 1;
    return {
      totalOrders: this.orders.length,
      totalRevenue: this.orders
        .filter((o) => o.status !== "cancelled" && o.paymentStatus === "paid")
        .reduce((sum, o) => sum + o.total, 0),
      countsByStatus,
    };
  }

  async marketplaceStats(): Promise<MarketplaceStatsRow> {
    const rows = this.orders.filter((o) => o.channel === "marketplace" && o.status !== "cancelled");
    const names = [...new Set(rows.map((o) => o.marketplaceName ?? ""))];
    const channels = names
      .map((marketplace) => {
        const mine = rows.filter((o) => o.marketplaceName === marketplace);
        return {
          marketplace,
          revenue: mine.reduce((sum, o) => sum + o.total, 0),
          orders: mine.length,
          skus: new Set(mine.flatMap((o) => o.items.map((i) => i.sku))).size,
        };
      })
      .sort((a, b) => b.revenue - a.revenue || a.marketplace.localeCompare(b.marketplace));
    return {
      totalRevenue: channels.reduce((sum, c) => sum + c.revenue, 0),
      totalOrders: rows.length,
      uniqueSkus: new Set(rows.flatMap((o) => o.items.map((i) => i.sku))).size,
      channels,
    };
  }

  async findMarketplaceOrder(marketplaceName: string, invoiceNumber: string) {
    const row = this.orders.find(
      (o) =>
        o.channel === "marketplace" &&
        o.marketplaceName === marketplaceName &&
        o.invoiceNumber === invoiceNumber,
    );
    if (!row) return null;
    const { items: _i, createdByActor: _c, ...order } = row;
    return order;
  }

  async listDeliveries(filter: DeliveryFilter) {
    return this.orders
      .filter((o) => o.deliveryDate !== null && filter.statuses.includes(o.status))
      .filter((o) => !filter.fromDay || (o.deliveryDate ?? "") >= filter.fromDay)
      .filter((o) => !filter.toDay || (o.deliveryDate ?? "") <= filter.toDay)
      .filter((o) => !filter.beforeDay || (o.deliveryDate ?? "") < filter.beforeDay)
      .sort(
        (a, b) =>
          (a.deliveryDate ?? "").localeCompare(b.deliveryDate ?? "") ||
          a.invoiceNumber.localeCompare(b.invoiceNumber),
      )
      .map(({ items: _i, createdByActor: _c, ...order }) => order);
  }

  readonly deleted: StoredOrder[] = [];

  async softDelete(id: string, _actor: Actor) {
    const index = this.orders.findIndex((o) => o.id === id);
    const [row] = index >= 0 ? this.orders.splice(index, 1) : [];
    if (!row) throw new Error("order not found");
    this.deleted.push(row);
  }

  async updateItem(itemId: string, patch: OrderItemPatch, _actor: Actor) {
    for (const order of this.orders) {
      const item = order.items.find((i) => i.id === itemId);
      if (item) {
        item.isPacked = patch.isPacked;
        return;
      }
    }
    throw new Error("order item not found");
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
