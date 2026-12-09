import type { PermissionCode } from "@khena/shared";
import type { NewPermission, Permission } from "../../src/domain/access/permission";
import type { PermissionRepository } from "../../src/domain/access/permission.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { offsetOf, type PageQuery, type Paginated } from "../../src/domain/shared/pagination";
import type { InMemoryAccessStore } from "./in-memory-access-store";

export class InMemoryPermissionRepository implements PermissionRepository {
  constructor(private readonly store: InMemoryAccessStore) {}

  private active(): Permission[] {
    return this.store.permissions
      .filter((p) => p.deletedBy === null)
      .map(({ id, code, module, action }) => ({ id, code, module, action }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  async listAll() {
    return this.active();
  }

  async list(query: PageQuery): Promise<Paginated<Permission>> {
    const all = this.active();
    return {
      items: all.slice(offsetOf(query), offsetOf(query) + query.limit),
      total: all.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async findByCodes(codes: PermissionCode[]) {
    return this.active().filter((p) => codes.includes(p.code));
  }

  async insertMissing(entries: NewPermission[], actor: Actor) {
    const by = actorToAuditString(actor);
    let inserted = 0;
    for (const entry of entries) {
      if (this.store.permissions.some((p) => p.code === entry.code && p.deletedBy === null))
        continue;
      this.store.permissions.push({
        id: this.store.nextId("perm"),
        ...entry,
        createdBy: by,
        updatedBy: by,
        deletedBy: null,
      });
      inserted += 1;
    }
    return inserted;
  }

  async codesByRoleId(roleId: string) {
    const ids = new Set(
      this.store.rolePermissions
        .filter((rp) => rp.roleId === roleId && rp.deletedBy === null)
        .map((rp) => rp.permissionId),
    );
    return this.active()
      .filter((p) => ids.has(p.id))
      .map((p) => p.code);
  }
}
