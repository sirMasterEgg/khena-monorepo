import { and, asc, eq, sql } from "drizzle-orm";
import type { Finish } from "../../../domain/catalog/finish";
import type { FinishRepository } from "../../../domain/catalog/finish.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type PageQuery, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, notDeleted } from "../query-helpers";
import { colors, finishes } from "../schema";

function toFinish(row: typeof finishes.$inferSelect): Finish {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

export class DrizzleFinishRepository implements FinishRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(finishes)
      .where(and(eq(finishes.id, id), notDeleted(finishes)))
      .limit(1);
    return row ? toFinish(row) : null;
  }

  async findByName(name: string) {
    const [row] = await this.db
      .select()
      .from(finishes)
      .where(and(sql`lower(${finishes.name}) = lower(${name})`, notDeleted(finishes)))
      .limit(1);
    return row ? toFinish(row) : null;
  }

  async list(query: PageQuery): Promise<Paginated<Finish>> {
    const where = notDeleted(finishes);
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(finishes)
        .where(where)
        .orderBy(asc(finishes.name), asc(finishes.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(finishes).where(where),
    ]);
    return {
      items: rows.map(toFinish),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: { id: string; name: string }, actor: Actor) {
    const [row] = await this.db
      .insert(finishes)
      .values({ ...data, ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert finish returned no row");
    return toFinish(row);
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(finishes)
      .set(auditDelete(actor))
      .where(and(eq(finishes.id, id), notDeleted(finishes)));
  }

  async countActiveColors(id: string) {
    const [row] = await this.db
      .select({ total: countAll })
      .from(colors)
      .where(and(eq(colors.finishId, id), notDeleted(colors)));
    return row?.total ?? 0;
  }
}
