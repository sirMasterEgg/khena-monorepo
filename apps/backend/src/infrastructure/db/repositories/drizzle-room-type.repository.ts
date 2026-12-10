import { and, asc, eq, getTableColumns, ilike, sql } from "drizzle-orm";
import type { RoomType, RoomTypeWithCount } from "../../../domain/catalog/room-type";
import type { NewRoomType, RoomTypeRepository } from "../../../domain/catalog/room-type.repository";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { offsetOf, type PageQuery, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import { roomTypes } from "../schema";

type Row = typeof roomTypes.$inferSelect;

function toRoomType(row: Row): RoomType {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

export class DrizzleRoomTypeRepository implements RoomTypeRepository {
  constructor(private readonly db: DbExecutor) {}

  // Kolom ditulis lengkap dengan nama tabel (lihat catatan di DrizzleCategoryRepository).
  private readonly categoryCount = sql<number>`(
    select cast(count(*) as integer) from "categories"
    where "categories"."room_type_id" = "room_types"."id" and "categories"."deleted_at" is null
  )`;

  async findById(id: string): Promise<RoomTypeWithCount | null> {
    const [row] = await this.db
      .select({ ...getTableColumns(roomTypes), categoryCount: this.categoryCount })
      .from(roomTypes)
      .where(and(eq(roomTypes.id, id), notDeleted(roomTypes)))
      .limit(1);
    return row ? { ...toRoomType(row), categoryCount: row.categoryCount } : null;
  }

  async findBySlug(slug: string) {
    const [row] = await this.db
      .select()
      .from(roomTypes)
      .where(and(eq(roomTypes.slug, slug), notDeleted(roomTypes)))
      .limit(1);
    return row ? toRoomType(row) : null;
  }

  async list(query: PageQuery & { search?: string }): Promise<Paginated<RoomTypeWithCount>> {
    const where = and(
      notDeleted(roomTypes),
      query.search ? ilike(roomTypes.name, `%${escapeLike(query.search)}%`) : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.db
        .select({ ...getTableColumns(roomTypes), categoryCount: this.categoryCount })
        .from(roomTypes)
        .where(where)
        .orderBy(asc(roomTypes.sortOrder), asc(roomTypes.name), asc(roomTypes.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(roomTypes).where(where),
    ]);
    return {
      items: rows.map((row) => ({ ...toRoomType(row), categoryCount: row.categoryCount })),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewRoomType, actor: Actor) {
    const [row] = await this.db
      .insert(roomTypes)
      .values({ ...data, ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert room type returned no row");
    return toRoomType(row);
  }

  async update(id: string, patch: Partial<Omit<NewRoomType, "id">>, actor: Actor) {
    const [row] = await this.db
      .update(roomTypes)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(roomTypes.id, id), notDeleted(roomTypes)))
      .returning();
    if (!row) throw new NotFoundError("room type not found");
    return toRoomType(row);
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(roomTypes)
      .set(auditDelete(actor))
      .where(and(eq(roomTypes.id, id), notDeleted(roomTypes)));
  }
}
