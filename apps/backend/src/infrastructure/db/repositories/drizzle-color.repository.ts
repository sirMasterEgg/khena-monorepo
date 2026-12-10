import { and, asc, eq, getTableColumns, ilike, sql } from "drizzle-orm";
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
import { colors, finishes, productVariants } from "../schema";

type ColorRow = typeof colors.$inferSelect;

type ColorJoined = ColorRow & { finishName: string | null };

function toColor(row: ColorJoined): Color {
  return {
    id: row.id,
    name: row.name,
    hexCode: row.hexCode,
    finish: row.finishId && row.finishName ? { id: row.finishId, name: row.finishName } : null,
    swatchMediaId: row.swatchMediaId,
    notes: row.notes,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

export class DrizzleColorRepository implements ColorRepository {
  constructor(private readonly db: DbExecutor) {}

  private selectJoined() {
    return this.db
      .select({ ...getTableColumns(colors), finishName: finishes.name })
      .from(colors)
      .leftJoin(finishes, eq(colors.finishId, finishes.id));
  }

  async findById(id: string) {
    const [row] = await this.selectJoined()
      .where(and(eq(colors.id, id), notDeleted(colors)))
      .limit(1);
    return row ? toColor(row) : null;
  }

  async findByName(name: string) {
    const [row] = await this.selectJoined()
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
      this.selectJoined()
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
    return this.reload(row.id);
  }

  async update(id: string, patch: Partial<Omit<NewColor, "id">>, actor: Actor) {
    const [row] = await this.db
      .update(colors)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(colors.id, id), notDeleted(colors)))
      .returning();
    if (!row) throw new NotFoundError("color not found");
    return this.reload(row.id);
  }

  private async reload(id: string): Promise<Color> {
    const color = await this.findById(id);
    if (!color) throw new NotFoundError("color not found");
    return color;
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
