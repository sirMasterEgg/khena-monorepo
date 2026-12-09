import type { PermissionCode } from "@khena/shared";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { NewPermission, Permission } from "../../../domain/access/permission";
import type { PermissionRepository } from "../../../domain/access/permission.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type PageQuery, type Paginated } from "../../../domain/shared/pagination";
import { auditInsert } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, notDeleted } from "../query-helpers";
import { permissions, rolePermissions } from "../schema";

type PermissionRow = typeof permissions.$inferSelect;

function toPermission(row: PermissionRow): Permission {
  // `code` selalu berasal dari registry (disinkronkan saat start), jadi cast ke PermissionCode aman.
  return { id: row.id, code: row.code as PermissionCode, module: row.module, action: row.action };
}

export class DrizzlePermissionRepository implements PermissionRepository {
  constructor(private readonly db: DbExecutor) {}

  async listAll(): Promise<Permission[]> {
    const rows = await this.db
      .select()
      .from(permissions)
      .where(notDeleted(permissions))
      .orderBy(asc(permissions.code));
    return rows.map(toPermission);
  }

  async list(query: PageQuery): Promise<Paginated<Permission>> {
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(permissions)
        .where(notDeleted(permissions))
        .orderBy(asc(permissions.code))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(permissions).where(notDeleted(permissions)),
    ]);
    return {
      items: rows.map(toPermission),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async findByCodes(codes: PermissionCode[]): Promise<Permission[]> {
    if (codes.length === 0) return [];
    const rows = await this.db
      .select()
      .from(permissions)
      .where(and(inArray(permissions.code, codes), notDeleted(permissions)));
    return rows.map(toPermission);
  }

  async insertMissing(entries: NewPermission[], actor: Actor): Promise<number> {
    if (entries.length === 0) return 0;
    const audit = auditInsert(actor);
    const inserted = await this.db
      .insert(permissions)
      .values(entries.map((entry) => ({ id: Bun.randomUUIDv7(), ...entry, ...audit })))
      .onConflictDoNothing()
      .returning({ id: permissions.id });
    return inserted.length;
  }

  async codesByRoleId(roleId: string): Promise<PermissionCode[]> {
    const rows = await this.db
      .select({ code: permissions.code })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(
        and(
          eq(rolePermissions.roleId, roleId),
          notDeleted(rolePermissions),
          notDeleted(permissions),
        ),
      )
      .orderBy(asc(permissions.code));
    return rows.map((row) => row.code as PermissionCode);
  }
}
