import { and, asc, desc, eq, getTableColumns, ilike, inArray, or, sql } from "drizzle-orm";
import type { Product, ProductWithCategory } from "../../../domain/catalog/product";
import type {
  NewProduct,
  ProductListQuery,
  ProductListRow,
  ProductRepository,
  ProductStats,
} from "../../../domain/catalog/product.repository";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { offsetOf, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import {
  categories,
  productCareInstructions,
  productImages,
  productMedia,
  products,
  productVariants,
  stockMovements,
} from "../schema";

type ProductRow = typeof products.$inferSelect;

function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    categoryId: row.categoryId,
    name: row.name,
    slug: row.slug,
    baseSku: row.baseSku,
    description: row.description,
    materials: row.materials,
    status: row.status,
    weightGrams: row.weightGrams,
    depthCm: row.depthCm,
    widthCm: row.widthCm,
    heightCm: row.heightCm,
    productDimensionMediaId: row.productDimensionMediaId,
    boxWidthCm: row.boxWidthCm,
    boxDepthCm: row.boxDepthCm,
    boxHeightCm: row.boxHeightCm,
    boxWeightGrams: row.boxWeightGrams,
    boxDimensionMediaId: row.boxDimensionMediaId,
    minStockAlert: row.minStockAlert,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

// Agregat per produk sebagai subquery berkorelasi: satu query untuk seluruh halaman daftar.
const activeVariants = sql`${productVariants.productId} = ${products.id} and ${productVariants.deletedAt} is null`;
const variantCount = sql<number>`(select cast(count(*) as integer) from ${productVariants} where ${activeVariants})`;
const totalStock = sql<number>`coalesce((
  select cast(sum(${stockMovements.quantity}) as integer)
  from ${stockMovements}
  inner join ${productVariants} on ${productVariants.id} = ${stockMovements.variantId}
  where ${activeVariants}
), 0)`;
// min/max atas kolom bigint dikembalikan driver pg sebagai string, jadi dipetakan eksplisit ke number.
// Object key gambar pertama (sortOrder, lalu waktu dibuat) sebagai thumbnail daftar produk.
const thumbnailKey = sql<string | null>`(
  select ${productImages.objectKey} from ${productImages}
  where ${productImages.productId} = ${products.id} and ${productImages.deletedAt} is null
  order by ${productImages.sortOrder}, ${productImages.createdAt}, ${productImages.id}
  limit 1
)`;
const toNullableNumber = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);
const priceOf = (fn: "min" | "max") =>
  sql<
    number | null
  >`(select ${sql.raw(fn)}(${productVariants.price}) from ${productVariants} where ${activeVariants})`.mapWith(
    toNullableNumber,
  );
const minPrice = priceOf("min");
const maxPrice = priceOf("max");

export class DrizzleProductRepository implements ProductRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string): Promise<ProductWithCategory | null> {
    const [row] = await this.db
      .select({ product: products, category: { id: categories.id, name: categories.name } })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(and(eq(products.id, id), notDeleted(products)))
      .limit(1);
    return row ? { ...toProduct(row.product), category: row.category } : null;
  }

  async findBySlug(slug: string) {
    const [row] = await this.db
      .select()
      .from(products)
      .where(and(eq(products.slug, slug), notDeleted(products)))
      .limit(1);
    return row ? toProduct(row) : null;
  }

  async findByBaseSku(baseSku: string) {
    const [row] = await this.db
      .select()
      .from(products)
      .where(and(eq(products.baseSku, baseSku), notDeleted(products)))
      .limit(1);
    return row ? toProduct(row) : null;
  }

  async list(query: ProductListQuery): Promise<Paginated<ProductListRow>> {
    const pattern = query.search ? `%${escapeLike(query.search)}%` : undefined;
    const where = and(
      notDeleted(products),
      query.categoryId ? eq(products.categoryId, query.categoryId) : undefined,
      query.status ? eq(products.status, query.status) : undefined,
      pattern
        ? or(
            ilike(products.name, pattern),
            ilike(products.slug, pattern),
            ilike(products.baseSku, pattern),
          )
        : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.db
        .select({
          ...getTableColumns(products),
          categoryName: categories.name,
          variantCount,
          totalStock,
          minPrice,
          maxPrice,
          thumbnailKey,
        })
        .from(products)
        .innerJoin(categories, eq(products.categoryId, categories.id))
        .where(where)
        .orderBy(...this.orderBy(query))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(products).where(where),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        baseSku: row.baseSku,
        status: row.status,
        category: { id: row.categoryId, name: row.categoryName },
        variantCount: row.variantCount,
        totalStock: row.totalStock,
        minPrice: row.minPrice,
        maxPrice: row.maxPrice,
        thumbnailKey: row.thumbnailKey,
        updatedAt: row.updatedAt,
        updatedBy: row.updatedBy,
      })),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  private orderBy(query: ProductListQuery) {
    const direction = (query.order ?? "desc") === "asc" ? asc : desc;
    switch (query.sort) {
      case "name":
        return [direction(products.name), asc(products.id)];
      case "status":
        return [direction(products.status), asc(products.name), asc(products.id)];
      case "createdAt":
        return [direction(products.createdAt), asc(products.id)];
      default:
        return [desc(products.updatedAt), asc(products.id)];
    }
  }

  async listAllActive(): Promise<ProductWithCategory[]> {
    const rows = await this.db
      .select({ product: products, category: { id: categories.id, name: categories.name } })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(notDeleted(products))
      .orderBy(asc(products.name), asc(products.baseSku));
    return rows.map((row) => ({ ...toProduct(row.product), category: row.category }));
  }

  async stats(): Promise<ProductStats> {
    const [counts] = await this.db
      .select({
        total: countAll,
        published: sql<number>`cast(count(*) filter (where ${products.status} = 'published') as integer)`,
        draft: sql<number>`cast(count(*) filter (where ${products.status} = 'draft') as integer)`,
        scheduled: sql<number>`cast(count(*) filter (where ${products.status} = 'scheduled') as integer)`,
        archived: sql<number>`cast(count(*) filter (where ${products.status} = 'archived') as integer)`,
        outOfStock: sql<number>`cast(count(*) filter (where ${totalStock} <= 0) as integer)`,
        inventory: sql<number>`cast(coalesce(sum(${totalStock}), 0) as integer)`,
      })
      .from(products)
      .where(notDeleted(products));
    return {
      totalProducts: counts?.total ?? 0,
      totalInventory: counts?.inventory ?? 0,
      totalOutOfStock: counts?.outOfStock ?? 0,
      totalPublished: counts?.published ?? 0,
      totalDraft: counts?.draft ?? 0,
      totalScheduled: counts?.scheduled ?? 0,
      totalArchived: counts?.archived ?? 0,
    };
  }

  async listMediaIds(productId: string) {
    const rows = await this.db
      .select({ mediaId: productMedia.mediaId })
      .from(productMedia)
      .where(and(eq(productMedia.productId, productId), notDeleted(productMedia)))
      .orderBy(asc(productMedia.sortOrder), asc(productMedia.id));
    return rows.map((r) => r.mediaId);
  }

  async replaceMedia(productId: string, mediaIds: string[], newId: () => string, actor: Actor) {
    const current = await this.db
      .select({ id: productMedia.id, mediaId: productMedia.mediaId })
      .from(productMedia)
      .where(and(eq(productMedia.productId, productId), notDeleted(productMedia)));
    const byMedia = new Map(current.map((r) => [r.mediaId, r.id]));
    const removed = current.filter((r) => !mediaIds.includes(r.mediaId)).map((r) => r.id);
    if (removed.length > 0) {
      await this.db
        .update(productMedia)
        .set(auditDelete(actor))
        .where(inArray(productMedia.id, removed));
    }
    for (const [index, mediaId] of mediaIds.entries()) {
      const existing = byMedia.get(mediaId);
      if (existing) {
        await this.db
          .update(productMedia)
          .set({ sortOrder: index, ...auditUpdate(actor) })
          .where(eq(productMedia.id, existing));
      } else {
        await this.db
          .insert(productMedia)
          .values({ id: newId(), productId, mediaId, sortOrder: index, ...auditInsert(actor) });
      }
    }
  }

  async listCareInstructionIds(productId: string) {
    const rows = await this.db
      .select({ id: productCareInstructions.careInstructionId })
      .from(productCareInstructions)
      .where(
        and(eq(productCareInstructions.productId, productId), notDeleted(productCareInstructions)),
      )
      .orderBy(asc(productCareInstructions.createdAt), asc(productCareInstructions.id));
    return rows.map((r) => r.id);
  }

  async replaceCareInstructions(
    productId: string,
    careInstructionIds: string[],
    newId: () => string,
    actor: Actor,
  ) {
    const current = await this.db
      .select({ id: productCareInstructions.id, careId: productCareInstructions.careInstructionId })
      .from(productCareInstructions)
      .where(
        and(eq(productCareInstructions.productId, productId), notDeleted(productCareInstructions)),
      );
    const have = new Set(current.map((r) => r.careId));
    const removed = current.filter((r) => !careInstructionIds.includes(r.careId)).map((r) => r.id);
    if (removed.length > 0) {
      await this.db
        .update(productCareInstructions)
        .set(auditDelete(actor))
        .where(inArray(productCareInstructions.id, removed));
    }
    const added = careInstructionIds.filter((id) => !have.has(id));
    if (added.length > 0) {
      await this.db.insert(productCareInstructions).values(
        added.map((careInstructionId) => ({
          id: newId(),
          productId,
          careInstructionId,
          ...auditInsert(actor),
        })),
      );
    }
  }

  async create(data: NewProduct, actor: Actor) {
    const [row] = await this.db
      .insert(products)
      .values({ ...data, ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert product returned no row");
    return toProduct(row);
  }

  async update(id: string, patch: Partial<Omit<NewProduct, "id">>, actor: Actor) {
    const [row] = await this.db
      .update(products)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(products.id, id), notDeleted(products)))
      .returning();
    if (!row) throw new NotFoundError("product not found");
    return toProduct(row);
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(products)
      .set(auditDelete(actor))
      .where(and(eq(products.id, id), notDeleted(products)));
  }
}
