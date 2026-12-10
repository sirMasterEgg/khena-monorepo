import { and, desc, eq, ilike, isNull, or, type SQL, sql } from "drizzle-orm";
import {
  type Customer,
  type CustomerWithRecent,
  loyalWindowStart,
  NEW_CUSTOMER_DAYS,
  VIP_LIFETIME_VALUE,
} from "../../../domain/customer/customer";
import type {
  CustomerListQuery,
  CustomerPatch,
  CustomerRepository,
  CustomerStats,
  NewCustomer,
} from "../../../domain/customer/customer.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type Paginated } from "../../../domain/shared/pagination";
import { auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import { customers, orders } from "../schema";

type CustomerRow = typeof customers.$inferSelect;

function toCustomer(row: CustomerRow): Customer {
  const { deletedAt: _deletedAt, deletedBy: _deletedBy, ...rest } = row;
  return rest;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Jumlah order completed 12 bulan terakhir milik customer pada baris yang sedang dibaca. */
function recentCompletedExpr(now: Date) {
  return sql<number>`(
    select cast(count(*) as integer) from ${orders}
    where ${orders.customerId} = ${customers.id}
      and ${orders.status} = 'completed'
      and ${orders.deletedAt} is null
      and ${orders.orderDate} >= ${loyalWindowStart(now).toISOString()}::timestamptz
  )`;
}

/** Ekspresi segmen di SQL. Urutan dan ambang HARUS sama dengan `resolveCustomerSegment`. */
function segmentExpr(now: Date, recent: SQL<number>) {
  const newSince = new Date(now.getTime() - NEW_CUSTOMER_DAYS * DAY_MS).toISOString();
  return sql<string>`case
    when ${customers.lifetimeValue} >= ${VIP_LIFETIME_VALUE} then 'vip'
    when ${recent} >= 3 then 'loyal'
    when ${customers.joinedAt} >= ${newSince}::timestamptz then 'new'
    else 'regular' end`;
}

export class DrizzleCustomerRepository implements CustomerRepository {
  constructor(private readonly db: DbExecutor) {}

  private async one(where: SQL | undefined): Promise<Customer | null> {
    const [row] = await this.db
      .select()
      .from(customers)
      .where(and(notDeleted(customers), where))
      .limit(1);
    return row ? toCustomer(row) : null;
  }

  findById(id: string) {
    return this.one(eq(customers.id, id));
  }

  async findByIdWithRecent(id: string, now: Date): Promise<CustomerWithRecent | null> {
    const [row] = await this.db
      .select({ customer: customers, recent: recentCompletedExpr(now) })
      .from(customers)
      .where(and(notDeleted(customers), eq(customers.id, id)))
      .limit(1);
    return row ? { ...toCustomer(row.customer), recentCompletedOrders: row.recent } : null;
  }

  findByEmail(email: string) {
    return this.one(eq(customers.email, email));
  }

  findByPhone(phone: string) {
    return this.one(eq(customers.phone, phone));
  }

  async lockUser(userId: string) {
    await this.db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);
  }

  findByUserId(userId: string) {
    return this.one(eq(customers.userId, userId));
  }

  findUnlinkedByEmail(email: string) {
    return this.one(and(eq(customers.email, email), isNull(customers.userId)));
  }

  findUnlinkedByPhone(phone: string) {
    return this.one(and(eq(customers.phone, phone), isNull(customers.userId)));
  }

  async linkUser(customerId: string, userId: string, actor: Actor) {
    const [row] = await this.db
      .update(customers)
      .set({ userId, ...auditUpdate(actor) })
      .where(and(eq(customers.id, customerId), notDeleted(customers)))
      .returning();
    if (!row) throw new Error("link customer returned no row");
    return toCustomer(row);
  }

  async create(data: NewCustomer, actor: Actor) {
    const [row] = await this.db
      .insert(customers)
      .values({ ...data, userId: data.userId ?? null, ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert customer returned no row");
    return toCustomer(row);
  }

  async update(id: string, patch: CustomerPatch, actor: Actor) {
    const [row] = await this.db
      .update(customers)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(customers.id, id), notDeleted(customers)))
      .returning();
    if (!row) throw new Error("update customer returned no row");
    return toCustomer(row);
  }

  async recordCompletedOrder(
    customerId: string,
    orderTotal: number,
    orderDate: Date,
    actor: Actor,
  ) {
    const date = orderDate.toISOString();
    await this.db
      .update(customers)
      .set({
        totalOrder: sql`${customers.totalOrder} + 1`,
        lifetimeValue: sql`${customers.lifetimeValue} + ${orderTotal}`,
        lastOrderAt: sql`greatest(coalesce(${customers.lastOrderAt}, ${date}::timestamptz), ${date}::timestamptz)`,
        ...auditUpdate(actor),
      })
      .where(and(eq(customers.id, customerId), notDeleted(customers)));
  }

  async list(query: CustomerListQuery): Promise<Paginated<CustomerWithRecent>> {
    const recent = recentCompletedExpr(query.now);
    const segment = segmentExpr(query.now, recent);
    const pattern = query.search ? `%${escapeLike(query.search)}%` : null;
    const where = and(
      notDeleted(customers),
      pattern
        ? or(
            ilike(customers.name, pattern),
            ilike(customers.email, pattern),
            ilike(customers.phone, pattern),
          )
        : undefined,
      query.segment !== "all" ? sql`${segment} = ${query.segment}` : undefined,
    );
    const column = {
      ltv: customers.lifetimeValue,
      totalOrder: customers.totalOrder,
      lastOrderAt: customers.lastOrderAt,
      joinedAt: customers.joinedAt,
      name: customers.name,
    }[query.sort];
    const order =
      query.dir === "asc" ? sql`${column} asc nulls first` : sql`${column} desc nulls last`;
    const [rows, [counted]] = await Promise.all([
      this.db
        .select({ customer: customers, recent })
        .from(customers)
        .where(where)
        .orderBy(order, desc(customers.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(customers).where(where),
    ]);
    return {
      items: rows.map((r) => ({ ...toCustomer(r.customer), recentCompletedOrders: r.recent })),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async listAll(now: Date): Promise<CustomerWithRecent[]> {
    const rows = await this.db
      .select({ customer: customers, recent: recentCompletedExpr(now) })
      .from(customers)
      .where(notDeleted(customers))
      .orderBy(desc(customers.joinedAt), desc(customers.id));
    return rows.map((r) => ({ ...toCustomer(r.customer), recentCompletedOrders: r.recent }));
  }

  async stats(now: Date): Promise<CustomerStats> {
    const newSince = new Date(now.getTime() - NEW_CUSTOMER_DAYS * DAY_MS).toISOString();
    const [row] = await this.db
      .select({
        total: countAll,
        vip: sql<number>`cast(count(*) filter (where ${customers.lifetimeValue} >= ${VIP_LIFETIME_VALUE}) as integer)`,
        newThisMonth: sql<number>`cast(count(*) filter (where ${customers.joinedAt} >= ${newSince}::timestamptz) as integer)`,
        avg: sql<string | null>`avg(${customers.lifetimeValue})`,
      })
      .from(customers)
      .where(notDeleted(customers));
    return {
      totalCustomers: row?.total ?? 0,
      vipCustomers: row?.vip ?? 0,
      newThisMonth: row?.newThisMonth ?? 0,
      avgLifetimeValue: row?.avg ? Math.round(Number(row.avg)) : 0,
    };
  }
}
