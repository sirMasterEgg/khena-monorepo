import type { PermissionCode } from "@khena/shared";
import { and, asc, eq, ilike, inArray, sql } from "drizzle-orm";
import type { Role } from "../../../domain/access/role";
import type { RoleListQuery, RoleRepository } from "../../../domain/access/role.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, notDeleted } from "../query-helpers";
import { permissions, rolePermissions, roles } from "../schema";
import { escapeLike } from "./drizzle-administrator.repository";

type RoleRow = typeof roles.$inferSelect;

function toRole(row: RoleRow, permissionCodes: PermissionCode[]): Role {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isSystem: row.isSystem,
    permissionCodes,
    audit: {
      createdAt: row.createdAt,
      createdBy: row.createdBy,
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
    },
  };
}

export class DrizzleRoleRepository implements RoleRepository {
  constructor(private readonly db: DbExecutor) {}

  /** Permission aktif per role, urut berdasarkan code. */
  private async codesFor(roleIds: string[]): Promise<Map<string, PermissionCode[]>> {
    const result = new Map<string, PermissionCode[]>();
    if (roleIds.length === 0) return result;
    const rows = await this.db
      .select({ roleId: rolePermissions.roleId, code: permissions.code })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(
        and(
          inArray(rolePermissions.roleId, roleIds),
          notDeleted(rolePermissions),
          notDeleted(permissions),
        ),
      )
      .orderBy(asc(permissions.code));
    for (const row of rows) {
      const list = result.get(row.roleId) ?? [];
      list.push(row.code as PermissionCode);
      result.set(row.roleId, list);
    }
    return result;
  }

  private async hydrate(row: RoleRow | undefined): Promise<Role | null> {
    if (!row) return null;
    const codes = await this.codesFor([row.id]);
    return toRole(row, codes.get(row.id) ?? []);
  }

  async findById(id: string): Promise<Role | null> {
    const [row] = await this.db
      .select()
      .from(roles)
      .where(and(eq(roles.id, id), notDeleted(roles)))
      .limit(1);
    return this.hydrate(row);
  }

  async findByName(name: string): Promise<Role | null> {
    const [row] = await this.db
      .select()
      .from(roles)
      .where(and(sql`lower(${roles.name}) = lower(${name})`, notDeleted(roles)))
      .limit(1);
    return this.hydrate(row);
  }

  async list(query: RoleListQuery): Promise<Paginated<Role>> {
    const where = and(
      notDeleted(roles),
      query.search ? ilike(roles.name, `%${escapeLike(query.search)}%`) : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(roles)
        .where(where)
        .orderBy(asc(roles.name), asc(roles.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(roles).where(where),
    ]);
    const codes = await this.codesFor(rows.map((row) => row.id));
    return {
      items: rows.map((row) => toRole(row, codes.get(row.id) ?? [])),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(
    data: { name: string; description: string | null; isSystem?: boolean },
    actor: Actor,
  ): Promise<Role> {
    const [row] = await this.db
      .insert(roles)
      .values({
        id: Bun.randomUUIDv7(),
        name: data.name,
        description: data.description,
        isSystem: data.isSystem ?? false,
        ...auditInsert(actor),
      })
      .returning();
    if (!row) throw new Error("insert role returned no row");
    return toRole(row, []);
  }

  async update(
    id: string,
    patch: { name?: string; description?: string | null },
    actor: Actor,
  ): Promise<Role> {
    const [row] = await this.db
      .update(roles)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(roles.id, id), notDeleted(roles)))
      .returning();
    const role = await this.hydrate(row);
    if (!role) throw new Error("update role matched no row");
    return role;
  }

  async softDelete(id: string, actor: Actor): Promise<void> {
    await this.db
      .update(roles)
      .set(auditDelete(actor))
      .where(and(eq(roles.id, id), notDeleted(roles)));
  }

  async replacePermissions(roleId: string, permissionIds: string[], actor: Actor): Promise<void> {
    const current = await this.db
      .select({ id: rolePermissions.id, permissionId: rolePermissions.permissionId })
      .from(rolePermissions)
      .where(and(eq(rolePermissions.roleId, roleId), notDeleted(rolePermissions)));

    const wanted = new Set(permissionIds);
    const existing = new Set(current.map((row) => row.permissionId));
    const revokedIds = current.filter((row) => !wanted.has(row.permissionId)).map((row) => row.id);
    const added = permissionIds.filter((id) => !existing.has(id));

    if (revokedIds.length > 0) {
      await this.db
        .update(rolePermissions)
        .set(auditDelete(actor))
        .where(inArray(rolePermissions.id, revokedIds));
    }
    if (added.length > 0) {
      const audit = auditInsert(actor);
      await this.db
        .insert(rolePermissions)
        .values(
          added.map((permissionId) => ({ id: Bun.randomUUIDv7(), roleId, permissionId, ...audit })),
        );
    }
  }
}
