import type { DashboardGroupBy, OrderChannel, OrderStatus } from "@khena/shared";
import { and, asc, desc, eq, gte, inArray, lt, notInArray, sql } from "drizzle-orm";
import type {
  BucketRows,
  DashboardQuery,
  DraftProductRow,
  InstantRange,
  PendingOrderRow,
  RecentOrderRow,
  SalesBucketRow,
  TopProductRow,
  UnreadMessageRow,
} from "../../../application/ports/dashboard.query";
import type { DbExecutor } from "../executor";
import { countAll, notDeleted } from "../query-helpers";
import { customers, inquiries, orders, products } from "../schema";

const AWAITING: OrderStatus[] = ["pending", "processing"];
/** POS dan marketplace selesai saat dicatat: bukan pekerjaan lanjutan untuk tim sales/gudang. */
const SELF_SERVICE_CHANNELS: OrderChannel[] = ["pos", "marketplace"];

interface TopRaw extends Record<string, unknown> {
  variant_id: string;
  sku: string;
  product_name: string;
  color_name: string | null;
  quantity_sold: string | number;
  revenue: string | number;
  image_key: string | null;
}

/** Order yang dihitung sebagai penjualan: tidak dibatalkan dan sudah dibayar, dalam rentang. */
function countedOrders(range: InstantRange) {
  return and(
    notDeleted(orders),
    sql`${orders.status} <> 'cancelled'`,
    eq(orders.paymentStatus, "paid"),
    gte(orders.orderDate, range.from),
    lt(orders.orderDate, range.to),
  );
}

export class DrizzleDashboardQuery implements DashboardQuery {
  constructor(private readonly db: DbExecutor) {}

  async summary(range: InstantRange) {
    const [row] = await this.db
      .select({
        revenue: sql<string>`cast(coalesce(sum(${orders.total}), 0) as bigint)`,
        total: countAll,
      })
      .from(orders)
      .where(countedOrders(range));
    return { totalRevenue: Number(row?.revenue ?? 0), totalOrders: row?.total ?? 0 };
  }

  async salesOverview(range: InstantRange, groupBy: DashboardGroupBy): Promise<SalesBucketRow[]> {
    // Bucket dihitung di kalender Jakarta; date_trunc('week') dimulai hari Senin.
    const local = sql`${orders.orderDate} at time zone 'Asia/Jakarta'`;
    const bucket =
      groupBy === "day"
        ? sql<string>`to_char(${local}, 'YYYY-MM-DD')`
        : groupBy === "week"
          ? sql<string>`to_char(date_trunc('week', ${local}), 'YYYY-MM-DD')`
          : sql<string>`to_char(date_trunc('month', ${local}), 'YYYY-MM-DD')`;
    const rows = await this.db
      .select({
        period: bucket,
        revenue: sql<string>`cast(coalesce(sum(${orders.total}), 0) as bigint)`,
        orders: countAll,
      })
      .from(orders)
      .where(countedOrders(range))
      .groupBy(bucket)
      .orderBy(bucket);
    return rows.map((r) => ({ period: r.period, revenue: Number(r.revenue), orders: r.orders }));
  }

  async recentOrders(range: InstantRange, limit: number): Promise<RecentOrderRow[]> {
    return this.db
      .select({
        id: orders.id,
        invoiceNumber: orders.invoiceNumber,
        orderDate: orders.orderDate,
        buyerName: orders.buyerName,
        total: orders.total,
        status: orders.status,
        channel: orders.channel,
      })
      .from(orders)
      .where(
        and(
          notDeleted(orders),
          gte(orders.orderDate, range.from),
          lt(orders.orderDate, range.to),
          notInArray(orders.channel, SELF_SERVICE_CHANNELS),
        ),
      )
      .orderBy(desc(orders.orderDate), desc(orders.createdAt), desc(orders.id))
      .limit(limit);
  }

  async topProducts(range: InstantRange, limit: number): Promise<TopProductRow[]> {
    const result = await this.db.execute<TopRaw>(sql`
      select i.variant_id, max(i.sku) as sku, max(i.product_name) as product_name,
        max(i.color_name) as color_name,
        cast(sum(i.quantity) as bigint) as quantity_sold,
        cast(sum(i.line_total) as bigint) as revenue,
        (select pi.object_key from product_images pi
          join product_variants v on v.id = i.variant_id
          where pi.product_id = v.product_id and pi.deleted_at is null
            and (pi.variant_id = v.id or pi.variant_id is null)
          order by (pi.variant_id is null), pi.sort_order, pi.created_at, pi.id limit 1) as image_key
      from order_items i
      join orders o on o.id = i.order_id
      where i.deleted_at is null and o.deleted_at is null
        and o.status <> 'cancelled' and o.payment_status = 'paid'
        and o.order_date >= ${range.from.toISOString()}::timestamptz
        and o.order_date < ${range.to.toISOString()}::timestamptz
      group by i.variant_id
      order by sum(i.quantity) desc, max(i.sku) asc
      limit ${limit}`);
    return result.rows.map((row) => ({
      variantId: row.variant_id,
      sku: row.sku,
      productName: row.product_name,
      colorName: row.color_name,
      quantitySold: Number(row.quantity_sold),
      revenue: Number(row.revenue),
      imageKey: row.image_key,
    }));
  }

  async newCustomers(range: InstantRange) {
    const [row] = await this.db
      .select({ total: countAll })
      .from(customers)
      .where(
        and(
          notDeleted(customers),
          gte(customers.joinedAt, range.from),
          lt(customers.joinedAt, range.to),
        ),
      );
    return row?.total ?? 0;
  }

  async contactMessages(range: InstantRange) {
    const [row] = await this.db
      .select({ total: countAll })
      .from(inquiries)
      .where(
        and(
          notDeleted(inquiries),
          gte(inquiries.createdAt, range.from),
          lt(inquiries.createdAt, range.to),
        ),
      );
    return row?.total ?? 0;
  }

  async ordersAwaitingAction(limit: number): Promise<BucketRows<PendingOrderRow>> {
    const where = and(notDeleted(orders), inArray(orders.status, AWAITING));
    const [rows, [counted]] = await Promise.all([
      this.db
        .select({
          id: orders.id,
          invoiceNumber: orders.invoiceNumber,
          orderDate: orders.orderDate,
          buyerName: orders.buyerName,
          total: orders.total,
          status: orders.status,
          channel: orders.channel,
        })
        .from(orders)
        .where(where)
        // Yang paling lama menunggu di atas; id sebagai pemutus seri.
        .orderBy(asc(orders.orderDate), asc(orders.id))
        .limit(limit),
      this.db.select({ total: countAll }).from(orders).where(where),
    ]);
    return { total: counted?.total ?? 0, rows };
  }

  async unreadMessages(limit: number): Promise<BucketRows<UnreadMessageRow>> {
    const where = and(notDeleted(inquiries), sql`${inquiries.readAt} is null`);
    const [rows, [counted]] = await Promise.all([
      this.db
        .select({
          id: inquiries.id,
          name: inquiries.name,
          email: inquiries.email,
          subject: inquiries.subject,
          createdAt: inquiries.createdAt,
        })
        .from(inquiries)
        .where(where)
        .orderBy(desc(inquiries.createdAt), desc(inquiries.id))
        .limit(limit),
      this.db.select({ total: countAll }).from(inquiries).where(where),
    ]);
    return { total: counted?.total ?? 0, rows };
  }

  async draftProducts(limit: number): Promise<BucketRows<DraftProductRow>> {
    const where = and(notDeleted(products), eq(products.status, "draft"));
    const [rows, [counted]] = await Promise.all([
      this.db
        .select({
          id: products.id,
          name: products.name,
          baseSku: products.baseSku,
          updatedAt: products.updatedAt,
        })
        .from(products)
        .where(where)
        .orderBy(desc(products.updatedAt), desc(products.id))
        .limit(limit),
      this.db.select({ total: countAll }).from(products).where(where),
    ]);
    return { total: counted?.total ?? 0, rows };
  }
}
