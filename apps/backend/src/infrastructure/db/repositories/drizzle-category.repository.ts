import { and, asc, desc, eq, getTableColumns, ilike, sql } from "drizzle-orm";
import type { Category, CategoryStats, CategoryWithCount } from "../../../domain/catalog/category";
import type {
  CategoryListQuery,
  CategoryRepository,
  NewCategory,
} from "../../../domain/catalog/category.repository";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { offsetOf, type PageQuery, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import { categories, products, roomTypes } from "../schema";

type CategoryRow = typeof categories.$inferSelect;

function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    roomTypeId: row.roomTypeId,
    name: row.name,
    slug: row.slug,
    status: row.status,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

export class DrizzleCategoryRepository implements CategoryRepository {
  constructor(private readonly db: DbExecutor) {}

  // Jumlah produk aktif per kategori, dipakai list dan detail. Kolom ditulis lengkap dengan nama
  // tabel: Drizzle membuang kualifikasi tabel pada query satu-tabel, sehingga `${categories.id}`
  // di dalam subquery akan menjadi `"id"` milik `products` dan hasilnya selalu 0.
  private readonly productCount = sql<number>`(
    select cast(count(*) as integer) from "products"
    where "products"."category_id" = "categories"."id" and "products"."deleted_at" is null
  )`;

  private withCount(
    row: CategoryRow & { productCount: number; roomTypeName: string },
  ): CategoryWithCount {
    return {
      ...toCategory(row),
      roomType: { id: row.roomTypeId, name: row.roomTypeName },
      productCount: row.productCount,
    };
  }

  async findById(id: string) {
    const [row] = await this.db
      .select({
        ...getTableColumns(categories),
        productCount: this.productCount,
        roomTypeName: roomTypes.name,
      })
      .from(categories)
      .innerJoin(roomTypes, eq(categories.roomTypeId, roomTypes.id))
      .where(and(eq(categories.id, id), notDeleted(categories)))
      .limit(1);
    return row ? this.withCount(row) : null;
  }

  async findBySlug(slug: string) {
    const [row] = await this.db
      .select()
      .from(categories)
      .where(and(eq(categories.slug, slug), notDeleted(categories)))
      .limit(1);
    return row ? toCategory(row) : null;
  }

  async list(query: CategoryListQuery): Promise<Paginated<CategoryWithCount>> {
    const where = and(
      notDeleted(categories),
      query.status ? eq(categories.status, query.status) : undefined,
      query.roomTypeId ? eq(categories.roomTypeId, query.roomTypeId) : undefined,
      query.search ? ilike(categories.name, `%${escapeLike(query.search)}%`) : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.db
        .select({
          ...getTableColumns(categories),
          productCount: this.productCount,
          roomTypeName: roomTypes.name,
        })
        .from(categories)
        .innerJoin(roomTypes, eq(categories.roomTypeId, roomTypes.id))
        .where(where)
        .orderBy(...this.orderBy(query))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(categories).where(where),
    ]);
    return {
      items: rows.map((row) => this.withCount(row)),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  private orderBy(query: CategoryListQuery) {
    const direction = query.order === "desc" ? desc : asc;
    switch (query.sort) {
      case "name":
        return [direction(categories.name), asc(categories.id)];
      case "roomType":
        return [direction(roomTypes.name), asc(categories.sortOrder), asc(categories.name)];
      case "createdAt":
        return [direction(categories.createdAt), asc(categories.id)];
      default:
        return [direction(categories.sortOrder), direction(categories.name), asc(categories.id)];
    }
  }

  async stats(): Promise<CategoryStats> {
    const [row] = await this.db
      .select({
        total: countAll,
        published: sql<number>`cast(count(*) filter (where ${categories.status} = 'published') as integer)`,
        draft: sql<number>`cast(count(*) filter (where ${categories.status} = 'draft') as integer)`,
        rooms: sql<number>`cast(count(distinct ${categories.roomTypeId}) as integer)`,
      })
      .from(categories)
      .where(notDeleted(categories));
    return {
      totalCategories: row?.total ?? 0,
      publishedCategories: row?.published ?? 0,
      draftCategories: row?.draft ?? 0,
      roomGroups: row?.rooms ?? 0,
    };
  }

  async listPublished(query: PageQuery): Promise<Paginated<Category>> {
    const where = and(notDeleted(categories), eq(categories.status, "published"));
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(categories)
        .where(where)
        .orderBy(asc(categories.sortOrder), asc(categories.name), asc(categories.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(categories).where(where),
    ]);
    return {
      items: rows.map(toCategory),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewCategory, actor: Actor) {
    const [row] = await this.db
      .insert(categories)
      .values({ ...data, ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert category returned no row");
    return toCategory(row);
  }

  async update(id: string, patch: Partial<Omit<NewCategory, "id">>, actor: Actor) {
    const [row] = await this.db
      .update(categories)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(categories.id, id), notDeleted(categories)))
      .returning();
    if (!row) throw new NotFoundError("category not found");
    return toCategory(row);
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(categories)
      .set(auditDelete(actor))
      .where(and(eq(categories.id, id), notDeleted(categories)));
  }

  async countActiveProducts(id: string) {
    const [row] = await this.db
      .select({ total: countAll })
      .from(products)
      .where(and(eq(products.categoryId, id), notDeleted(products)));
    return row?.total ?? 0;
  }
}
