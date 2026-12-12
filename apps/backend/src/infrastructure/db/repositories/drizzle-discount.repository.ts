import { and, desc, eq, gte, ilike, inArray, lte, ne, type SQL, sql } from "drizzle-orm";
import type { Discount, EntityTarget } from "../../../domain/discount/discount";
import type {
  DiscountListQuery,
  DiscountPatch,
  DiscountRepository,
  DiscountStats,
  DiscountWithUsed,
  NewDiscount,
} from "../../../domain/discount/discount.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import {
  categories,
  collectionItems,
  collections,
  customers,
  discounts,
  orders,
  products,
  productVariants,
} from "../schema";

type DiscountRow = typeof discounts.$inferSelect;

function toDiscount(row: DiscountRow): Discount {
  const { deletedAt: _deletedAt, deletedBy: _deletedBy, ...rest } = row;
  return rest;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * `discounts.id` dibungkus `sql`: pada select satu tabel Drizzle menulis kolom di tingkat teratas
 * tanpa nama tabel, sehingga `"id"` di subquery jatuh ke `orders.id` dan hitungannya selalu 0.
 */
const outerDiscountId = sql`${discounts.id}`;

/** Jumlah order non-cancelled yang memakai diskon pada baris yang sedang dibaca. */
const usedExpr = sql<number>`(
  select cast(count(*) as integer) from ${orders}
  where ${orders.discountId} = ${outerDiscountId}
    and ${orders.deletedAt} is null
    and ${orders.status} <> 'cancelled'
)`;

export class DrizzleDiscountRepository implements DiscountRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(discounts)
      .where(and(eq(discounts.id, id), notDeleted(discounts)))
      .limit(1);
    return row ? toDiscount(row) : null;
  }

  async findByCode(code: string, exceptId?: string) {
    const [row] = await this.db
      .select()
      .from(discounts)
      .where(
        and(
          eq(discounts.code, code),
          notDeleted(discounts),
          exceptId ? ne(discounts.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    return row ? toDiscount(row) : null;
  }

  async findByCodeForUpdate(code: string) {
    const [row] = await this.db
      .select()
      .from(discounts)
      .where(and(eq(discounts.code, code), notDeleted(discounts)))
      .limit(1)
      .for("update");
    return row ? toDiscount(row) : null;
  }

  async countUsage(discountId: string) {
    const [row] = await this.db
      .select({ total: countAll })
      .from(orders)
      .where(
        and(eq(orders.discountId, discountId), notDeleted(orders), ne(orders.status, "cancelled")),
      );
    return row?.total ?? 0;
  }

  async list(query: DiscountListQuery): Promise<Paginated<DiscountWithUsed>> {
    const { now } = query;
    const statusFilter: Record<string, SQL | undefined> = {
      active: and(
        eq(discounts.status, "active"),
        lte(discounts.startDate, now),
        gte(discounts.endDate, now),
      ),
      scheduled: and(eq(discounts.status, "active"), sql`${discounts.startDate} > ${now}`),
      expired: and(eq(discounts.status, "active"), sql`${discounts.endDate} < ${now}`),
      inactive: eq(discounts.status, "inactive"),
    };
    const where = and(
      notDeleted(discounts),
      query.search ? ilike(discounts.code, `%${escapeLike(query.search)}%`) : undefined,
      query.status ? statusFilter[query.status] : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.db
        .select({ discount: discounts, used: usedExpr })
        .from(discounts)
        .where(where)
        .orderBy(desc(discounts.createdAt), desc(discounts.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(discounts).where(where),
    ]);
    return {
      items: rows.map((r) => ({ ...toDiscount(r.discount), used: r.used })),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewDiscount, actor: Actor) {
    const [row] = await this.db
      .insert(discounts)
      .values({ ...data, ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert discount returned no row");
    return toDiscount(row);
  }

  async update(id: string, patch: DiscountPatch, actor: Actor) {
    const [row] = await this.db
      .update(discounts)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(discounts.id, id), notDeleted(discounts)))
      .returning();
    if (!row) throw new Error("update discount returned no row");
    return toDiscount(row);
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(discounts)
      .set(auditDelete(actor))
      .where(and(eq(discounts.id, id), notDeleted(discounts)));
  }

  async stats(now: Date): Promise<DiscountStats> {
    const soon = new Date(now.getTime() + 7 * DAY_MS);
    const since = new Date(now.getTime() - 30 * DAY_MS);
    const used = sql`(
      select count(*) from ${orders}
      where ${orders.discountId} = ${discounts.id}
        and ${orders.deletedAt} is null and ${orders.status} <> 'cancelled'
    )`;
    const [[counts], [redemption]] = await Promise.all([
      this.db
        .select({
          all: countAll,
          active: sql<number>`cast(count(*) filter (where ${discounts.status} = 'active' and ${discounts.startDate} <= ${now} and ${discounts.endDate} >= ${now}) as integer)`,
          scheduled: sql<number>`cast(count(*) filter (where ${discounts.status} = 'active' and ${discounts.startDate} > ${now}) as integer)`,
          expired: sql<number>`cast(count(*) filter (where ${discounts.status} = 'active' and ${discounts.endDate} < ${now}) as integer)`,
          inactive: sql<number>`cast(count(*) filter (where ${discounts.status} = 'inactive') as integer)`,
          available: sql<number>`cast(count(*) filter (where ${discounts.status} = 'active' and ${discounts.startDate} <= ${now} and ${discounts.endDate} >= ${now} and (${discounts.usageLimit} is null or ${discounts.usageLimit} > ${used})) as integer)`,
          expiringSoon: sql<number>`cast(count(*) filter (where ${discounts.status} = 'active' and ${discounts.endDate} >= ${now} and ${discounts.endDate} <= ${soon}) as integer)`,
        })
        .from(discounts)
        .where(notDeleted(discounts)),
      this.db
        .select({
          total: countAll,
          impact: sql<
            string | null
          >`sum(${orders.discountAmount}) filter (where ${orders.orderDate} >= ${since})`,
        })
        .from(orders)
        .where(
          and(
            sql`${orders.discountId} is not null`,
            notDeleted(orders),
            ne(orders.status, "cancelled"),
          ),
        ),
    ]);
    return {
      totalActiveDiscounts: counts?.available ?? 0,
      totalExpiringSoon: counts?.expiringSoon ?? 0,
      totalRedemptions: redemption?.total ?? 0,
      totalRevenueImpact: Number(redemption?.impact ?? 0),
      statusCounts: {
        all: counts?.all ?? 0,
        active: counts?.active ?? 0,
        scheduled: counts?.scheduled ?? 0,
        expired: counts?.expired ?? 0,
        inactive: counts?.inactive ?? 0,
      },
    };
  }

  async findTargetName(type: EntityTarget, id: string): Promise<string | null> {
    const first = async (query: Promise<{ name: string }[]>) => (await query)[0]?.name ?? null;
    switch (type) {
      case "collection":
        return first(
          this.db
            .select({ name: collections.name })
            .from(collections)
            .where(and(eq(collections.id, id), notDeleted(collections)))
            .limit(1),
        );
      case "product":
        return first(
          this.db
            .select({ name: products.name })
            .from(products)
            .where(and(eq(products.id, id), notDeleted(products)))
            .limit(1),
        );
      case "category":
        return first(
          this.db
            .select({ name: categories.name })
            .from(categories)
            .where(and(eq(categories.id, id), notDeleted(categories)))
            .limit(1),
        );
      case "customer":
        return first(
          this.db
            .select({ name: customers.name })
            .from(customers)
            .where(and(eq(customers.id, id), notDeleted(customers)))
            .limit(1),
        );
    }
  }

  async collectionIdsByProductIds(productIds: string[]) {
    const map = new Map<string, string[]>();
    if (productIds.length === 0) return map;
    const rows = await this.db
      .selectDistinct({
        productId: productVariants.productId,
        collectionId: collectionItems.collectionId,
      })
      .from(collectionItems)
      .innerJoin(productVariants, eq(collectionItems.variantId, productVariants.id))
      .innerJoin(collections, eq(collectionItems.collectionId, collections.id))
      .where(
        and(
          inArray(productVariants.productId, productIds),
          notDeleted(collectionItems),
          notDeleted(productVariants),
          notDeleted(collections),
        ),
      );
    for (const row of rows) {
      const list = map.get(row.productId) ?? [];
      list.push(row.collectionId);
      map.set(row.productId, list);
    }
    return map;
  }
}
