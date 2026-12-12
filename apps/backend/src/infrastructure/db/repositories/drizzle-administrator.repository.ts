import { and, asc, eq, ilike, inArray, or } from "drizzle-orm";
import type { Administrator, AdministratorWithRole } from "../../../domain/access/administrator";
import type {
  AdministratorListQuery,
  AdministratorPatch,
  AdministratorRepository,
  NewAdministrator,
} from "../../../domain/access/administrator.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import { administrators, roles } from "../schema";

type AdministratorRow = typeof administrators.$inferSelect;

function toAdministrator(row: AdministratorRow): Administrator {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    roleId: row.roleId,
    authUserId: row.authUserId,
    audit: {
      createdAt: row.createdAt,
      createdBy: row.createdBy,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
    },
  };
}

export class DrizzleAdministratorRepository implements AdministratorRepository {
  constructor(private readonly db: DbExecutor) {}

  private async findOne(where: ReturnType<typeof and>): Promise<AdministratorWithRole | null> {
    const [row] = await this.db
      .select({ admin: administrators, role: { id: roles.id, name: roles.name } })
      .from(administrators)
      .innerJoin(roles, eq(administrators.roleId, roles.id))
      .where(where)
      .limit(1);
    return row ? { ...toAdministrator(row.admin), role: row.role } : null;
  }

  findById(id: string) {
    return this.findOne(and(eq(administrators.id, id), notDeleted(administrators)));
  }

  async findByIds(ids: string[]) {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(administrators)
      .where(and(inArray(administrators.id, ids), notDeleted(administrators)));
    return rows.map(toAdministrator);
  }

  findByEmail(email: string) {
    return this.findOne(and(eq(administrators.email, email), notDeleted(administrators)));
  }

  findActiveByAuthUserId(authUserId: string) {
    return this.findOne(and(eq(administrators.authUserId, authUserId), notDeleted(administrators)));
  }

  async list(query: AdministratorListQuery): Promise<Paginated<AdministratorWithRole>> {
    const pattern = query.search ? `%${escapeLike(query.search)}%` : undefined;
    const where = and(
      notDeleted(administrators),
      query.roleId ? eq(administrators.roleId, query.roleId) : undefined,
      pattern
        ? or(ilike(administrators.name, pattern), ilike(administrators.email, pattern))
        : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.db
        .select({ admin: administrators, role: { id: roles.id, name: roles.name } })
        .from(administrators)
        .innerJoin(roles, eq(administrators.roleId, roles.id))
        .where(where)
        .orderBy(asc(administrators.name), asc(administrators.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(administrators).where(where),
    ]);
    return {
      items: rows.map((row) => ({ ...toAdministrator(row.admin), role: row.role })),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewAdministrator, actor: Actor): Promise<Administrator> {
    const [row] = await this.db
      .insert(administrators)
      .values({ id: Bun.randomUUIDv7(), ...data, ...auditInsert(actor) })
      .returning();
    if (!row) throw new Error("insert administrator returned no row");
    return toAdministrator(row);
  }

  async update(id: string, patch: AdministratorPatch, actor: Actor): Promise<Administrator> {
    const [row] = await this.db
      .update(administrators)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(administrators.id, id), notDeleted(administrators)))
      .returning();
    if (!row) throw new Error("update administrator matched no row");
    return toAdministrator(row);
  }

  async softDelete(id: string, actor: Actor): Promise<void> {
    await this.db
      .update(administrators)
      .set(auditDelete(actor))
      .where(and(eq(administrators.id, id), notDeleted(administrators)));
  }

  async countByRoleId(roleId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: countAll })
      .from(administrators)
      .where(and(eq(administrators.roleId, roleId), notDeleted(administrators)));
    return row?.total ?? 0;
  }
}
