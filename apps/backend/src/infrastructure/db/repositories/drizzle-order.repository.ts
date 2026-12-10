import { ORDER_STATUSES, type OrderStatus } from "@khena/shared";
import { and, asc, desc, eq, gte, ilike, inArray, lte, ne, or, sql } from "drizzle-orm";
import type { Order, OrderItem, OrderWithItems } from "../../../domain/order/order";
import type {
  AdminOrderListQuery,
  DeliveryFilter,
  MarketplaceStatsRow,
  NewOrder,
  NewOrderItem,
  OrderItemPatch,
  OrderListRow,
  OrderPatch,
  OrderRepository,
  OrderStatsRow,
} from "../../../domain/order/order.repository";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { offsetOf, type PageQuery, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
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
    const orderBy =
      query.sort === "oldest"
        ? [asc(orders.orderDate), asc(orders.id)]
        : query.sort === "total"
          ? [desc(orders.total), desc(orders.id)]
          : [desc(orders.orderDate), desc(orders.id)];
    const pattern = query.search ? `%${escapeLike(query.search)}%` : undefined;
    const where = and(
      notDeleted(orders),
      query.status ? eq(orders.status, query.status) : undefined,
      query.statuses ? inArray(orders.status, query.statuses) : undefined,
      query.channel ? eq(orders.channel, query.channel) : undefined,
      query.marketplaceName ? eq(orders.marketplaceName, query.marketplaceName) : undefined,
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
        .orderBy(...orderBy)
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

  async findByIds(ids: string[]): Promise<OrderWithItems[]> {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(orders)
      .where(and(inArray(orders.id, ids), notDeleted(orders)));
    const byId = new Map(rows.map((row) => [row.id, row]));
    const result: OrderWithItems[] = [];
    for (const id of ids) {
      const found = await this.withItems(byId.get(id));
      if (found) result.push(found);
    }
    return result;
  }

  async stats(): Promise<OrderStatsRow> {
    const [rows, [revenue]] = await Promise.all([
      this.db
        .select({ status: orders.status, count: countAll })
        .from(orders)
        .where(notDeleted(orders))
        .groupBy(orders.status),
      this.db
        .select({
          total: sql<number>`cast(coalesce(sum(${orders.total}), 0) as bigint)`.mapWith(Number),
        })
        .from(orders)
        .where(
          and(notDeleted(orders), ne(orders.status, "cancelled"), eq(orders.paymentStatus, "paid")),
        ),
    ]);
    const countsByStatus = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as Record<
      OrderStatus,
      number
    >;
    for (const row of rows) countsByStatus[row.status] = row.count;
    return {
      totalOrders: Object.values(countsByStatus).reduce((sum, n) => sum + n, 0),
      totalRevenue: revenue?.total ?? 0,
      countsByStatus,
    };
  }

  async marketplaceStats(): Promise<MarketplaceStatsRow> {
    interface Raw extends Record<string, unknown> {
      marketplace: string;
      revenue: string | number;
      orders: string | number;
      skus: string | number;
    }
    interface UniqueRaw extends Record<string, unknown> {
      skus: string | number;
    }
    const base = sql`o.channel = 'marketplace' and o.deleted_at is null and o.status <> 'cancelled'`;
    const [perChannel, unique] = await Promise.all([
      this.db.execute<Raw>(sql`
        select o.marketplace_name as marketplace,
          cast(coalesce(sum(o.total), 0) as bigint) as revenue,
          count(*) as orders,
          (select count(distinct i.sku) from order_items i
             join orders o2 on o2.id = i.order_id
             where o2.marketplace_name = o.marketplace_name and o2.channel = 'marketplace'
               and o2.deleted_at is null and o2.status <> 'cancelled' and i.deleted_at is null) as skus
        from orders o where ${base}
        group by o.marketplace_name order by revenue desc, marketplace asc`),
      this.db.execute<UniqueRaw>(sql`
        select count(distinct i.sku) as skus from order_items i
        join orders o on o.id = i.order_id
        where ${base} and i.deleted_at is null`),
    ]);
    const channels = perChannel.rows.map((row) => ({
      marketplace: row.marketplace,
      revenue: Number(row.revenue),
      orders: Number(row.orders),
      skus: Number(row.skus),
    }));
    return {
      totalRevenue: channels.reduce((sum, c) => sum + c.revenue, 0),
      totalOrders: channels.reduce((sum, c) => sum + c.orders, 0),
      uniqueSkus: Number(unique.rows[0]?.skus ?? 0),
      channels,
    };
  }

  async findMarketplaceOrder(marketplaceName: string, invoiceNumber: string) {
    const [row] = await this.db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.channel, "marketplace"),
          eq(orders.marketplaceName, marketplaceName),
          eq(orders.invoiceNumber, invoiceNumber),
          notDeleted(orders),
        ),
      )
      .limit(1);
    return row ? toOrder(row) : null;
  }

  async listDeliveries(filter: DeliveryFilter): Promise<Order[]> {
    const rows = await this.db
      .select()
      .from(orders)
      .where(
        and(
          notDeleted(orders),
          sql`${orders.deliveryDate} is not null`,
          inArray(orders.status, filter.statuses),
          filter.fromDay ? gte(orders.deliveryDate, filter.fromDay) : undefined,
          filter.toDay ? lte(orders.deliveryDate, filter.toDay) : undefined,
          filter.beforeDay ? sql`${orders.deliveryDate} < ${filter.beforeDay}` : undefined,
        ),
      )
      .orderBy(asc(orders.deliveryDate), asc(orders.invoiceNumber));
    return rows.map(toOrder);
  }

  async softDelete(id: string, actor: Actor): Promise<void> {
    const audit = auditDelete(actor);
    const rows = await this.db
      .update(orders)
      .set(audit)
      .where(and(eq(orders.id, id), notDeleted(orders)))
      .returning({ id: orders.id });
    if (rows.length === 0) throw new NotFoundError("order not found");
    await this.db
      .update(orderItems)
      .set(audit)
      .where(and(eq(orderItems.orderId, id), notDeleted(orderItems)));
  }

  async updateItem(itemId: string, patch: OrderItemPatch, actor: Actor): Promise<void> {
    const rows = await this.db
      .update(orderItems)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(orderItems.id, itemId), notDeleted(orderItems)))
      .returning({ id: orderItems.id });
    if (rows.length === 0) throw new NotFoundError("order item not found");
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
