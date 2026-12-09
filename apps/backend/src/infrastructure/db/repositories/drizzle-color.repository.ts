import { and, asc, eq, ilike, sql } from "drizzle-orm";
import type { Color } from "../../../domain/catalog/color";
import type {
  ColorListQuery,
  ColorRepository,
  NewColor,
} from "../../../domain/catalog/color.repository";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { offsetOf, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import { colors, productVariants } from "../schema";

type ColorRow = typeof colors.$inferSelect;

function toColor(row: ColorRow): Color {
  return {
    id: row.id,
    name: row.name,
    hexCode: row.hexCode,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

export class DrizzleColorRepository implements ColorRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(colors)
      .where(and(eq(colors.id, id), notDeleted(colors)))
      .limit(1);
    return row ? toColor(row) : null;
  }

  async findByName(name: string) {
    const [row] = await this.db
      .select()
      .from(colors)
      .where(and(sql`lower(${colors.name}) = lower(${name})`, notDeleted(colors)))
      .limit(1);
    return row ? toColor(row) : null;
  }

  async list(query: ColorListQuery): Promise<Paginated<Color>> {
    const where = and(
      notDeleted(colors),
      query.search ? ilike(colors.name, `%${escapeLike(query.search)}%`) : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(colors)
        .where(where)
        .orderBy(asc(colors.name), asc(colors.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(colors).where(where),
    ]);
    return {
      items: rows.map(toColor),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewColor, actor: Actor) {
    const [row] = await this.db
      .insert(colors)
      .values({ ...data, ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert color returned no row");
    return toColor(row);
  }

  async update(id: string, patch: Partial<Omit<NewColor, "id">>, actor: Actor) {
    const [row] = await this.db
      .update(colors)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(colors.id, id), notDeleted(colors)))
      .returning();
    if (!row) throw new NotFoundError("color not found");
    return toColor(row);
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(colors)
      .set(auditDelete(actor))
      .where(and(eq(colors.id, id), notDeleted(colors)));
  }

  async countActiveVariants(id: string) {
    const [row] = await this.db
      .select({ total: countAll })
      .from(productVariants)
      .where(and(eq(productVariants.colorId, id), notDeleted(productVariants)));
    return row?.total ?? 0;
  }
}
