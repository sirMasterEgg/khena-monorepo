import { and, asc, desc, eq, getTableColumns, ilike, inArray, sql } from "drizzle-orm";
import type {
  Collection,
  CollectionItem,
  CollectionListItem,
  CollectionStats,
} from "../../../domain/collection/collection";
import type {
  CollectionListQuery,
  CollectionRepository,
  NewCollection,
} from "../../../domain/collection/collection.repository";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { offsetOf, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import { collectionItems, collections, products, productVariants } from "../schema";

type Row = typeof collections.$inferSelect;

function toCollection(row: Row): Collection {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    coverMediaId: row.coverMediaId,
    bannerMediaId: row.bannerMediaId,
    status: row.status,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

const SORT_COLUMNS = {
  name: collections.name,
  slug: collections.slug,
  createdAt: collections.createdAt,
} as const;

/** Item aktif yang varian dan produknya juga aktif. */
const liveItem = and(
  notDeleted(collectionItems),
  notDeleted(productVariants),
  notDeleted(products),
);

export class DrizzleCollectionRepository implements CollectionRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(collections)
      .where(and(eq(collections.id, id), notDeleted(collections)))
      .limit(1);
    return row ? toCollection(row) : null;
  }

  async findBySlug(slug: string) {
    const [row] = await this.db
      .select()
      .from(collections)
      .where(and(eq(collections.slug, slug), notDeleted(collections)))
      .limit(1);
    return row ? toCollection(row) : null;
  }

  async list(query: CollectionListQuery): Promise<Paginated<CollectionListItem>> {
    const filters = [notDeleted(collections)];
    if (query.status) filters.push(eq(collections.status, query.status));
    if (query.search) {
      const pattern = `%${escapeLike(query.search)}%`;
      filters.push(
        sql`(${ilike(collections.name, pattern)} or ${ilike(collections.slug, pattern)})`,
      );
    }
    const where = and(...filters);
    const column = SORT_COLUMNS[query.sort ?? "createdAt"];
    const direction = (query.order ?? "desc") === "asc" ? asc : desc;
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(collections)
        .where(where)
        .orderBy(direction(column), asc(collections.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(collections).where(where),
    ]);
    const totals = await this.countItems(rows.map((r) => r.id));
    return {
      items: rows.map((row) => ({ ...toCollection(row), totalProducts: totals.get(row.id) ?? 0 })),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  private async countItems(collectionIds: string[]): Promise<Map<string, number>> {
    if (collectionIds.length === 0) return new Map();
    const rows = await this.db
      .select({ collectionId: collectionItems.collectionId, total: countAll })
      .from(collectionItems)
      .innerJoin(productVariants, eq(collectionItems.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(and(inArray(collectionItems.collectionId, collectionIds), liveItem))
      .groupBy(collectionItems.collectionId);
    return new Map(rows.map((r) => [r.collectionId, r.total]));
  }

  async create(data: NewCollection, actor: Actor) {
    const [row] = await this.db
      .insert(collections)
      .values({ ...data, ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert collection returned no row");
    return toCollection(row);
  }

  async update(id: string, patch: Partial<Omit<NewCollection, "id">>, actor: Actor) {
    const [row] = await this.db
      .update(collections)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(collections.id, id), notDeleted(collections)))
      .returning();
    if (!row) throw new NotFoundError("collection not found");
    return toCollection(row);
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(collectionItems)
      .set(auditDelete(actor))
      .where(and(eq(collectionItems.collectionId, id), notDeleted(collectionItems)));
    await this.db
      .update(collections)
      .set(auditDelete(actor))
      .where(and(eq(collections.id, id), notDeleted(collections)));
  }

  async listItems(collectionId: string): Promise<CollectionItem[]> {
    const rows = await this.db
      .select({
        variantId: collectionItems.variantId,
        sku: productVariants.sku,
        productName: products.name,
        sortOrder: collectionItems.sortOrder,
      })
      .from(collectionItems)
      .innerJoin(productVariants, eq(collectionItems.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(and(eq(collectionItems.collectionId, collectionId), liveItem))
      .orderBy(asc(collectionItems.sortOrder), asc(productVariants.sku));
    return rows;
  }

  async replaceItems(
    collectionId: string,
    variantIds: string[],
    newItemId: () => string,
    actor: Actor,
  ) {
    const current = await this.db
      .select({ id: collectionItems.id, variantId: collectionItems.variantId })
      .from(collectionItems)
      .where(and(eq(collectionItems.collectionId, collectionId), notDeleted(collectionItems)));
    const byVariant = new Map(current.map((row) => [row.variantId, row.id]));
    const wanted = new Set(variantIds);

    const removed = current.filter((row) => !wanted.has(row.variantId)).map((row) => row.id);
    if (removed.length > 0) {
      await this.db
        .update(collectionItems)
        .set(auditDelete(actor))
        .where(inArray(collectionItems.id, removed));
    }
    for (const [index, variantId] of variantIds.entries()) {
      const existingId = byVariant.get(variantId);
      if (existingId) {
        await this.db
          .update(collectionItems)
          .set({ sortOrder: index, ...auditUpdate(actor) })
          .where(eq(collectionItems.id, existingId));
      } else {
        await this.db.insert(collectionItems).values({
          id: newItemId(),
          collectionId,
          variantId,
          sortOrder: index,
          ...auditInsert(actor),
        });
      }
    }
  }

  async findActiveVariantIds(ids: string[]) {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select({ id: productVariants.id })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(
        and(inArray(productVariants.id, ids), notDeleted(productVariants), notDeleted(products)),
      );
    return rows.map((r) => r.id);
  }

  async stats(): Promise<CollectionStats> {
    const [counts] = await this.db
      .select({
        total: countAll,
        published: sql<number>`cast(count(*) filter (where ${collections.status} = 'published') as integer)`,
        draft: sql<number>`cast(count(*) filter (where ${collections.status} = 'draft') as integer)`,
      })
      .from(collections)
      .where(notDeleted(collections));
    const [items] = await this.db
      .select({ total: countAll })
      .from(collectionItems)
      .innerJoin(collections, eq(collectionItems.collectionId, collections.id))
      .innerJoin(productVariants, eq(collectionItems.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(and(liveItem, notDeleted(collections)));
    return {
      totalCollections: counts?.total ?? 0,
      published: counts?.published ?? 0,
      draft: counts?.draft ?? 0,
      totalProductsInCollections: items?.total ?? 0,
    };
  }
}
