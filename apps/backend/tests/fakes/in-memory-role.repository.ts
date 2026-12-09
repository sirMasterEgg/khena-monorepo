import type { Role } from "../../src/domain/access/role";
import type { RoleListQuery, RoleRepository } from "../../src/domain/access/role.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { offsetOf, type Paginated } from "../../src/domain/shared/pagination";
import type { InMemoryAccessStore, StoredRole } from "./in-memory-access-store";
import { InMemoryPermissionRepository } from "./in-memory-permission.repository";

export class InMemoryRoleRepository implements RoleRepository {
  private readonly permissions: InMemoryPermissionRepository;

  constructor(private readonly store: InMemoryAccessStore) {
    this.permissions = new InMemoryPermissionRepository(store);
  }

  private async hydrate(row: StoredRole): Promise<Role> {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      isSystem: row.isSystem,
      permissionCodes: await this.permissions.codesByRoleId(row.id),
      audit: {
        createdAt: this.store.at,
        createdBy: row.createdBy,
        updatedAt: this.store.at,
        updatedBy: row.updatedBy,
      },
    };
  }

  private row(id: string): StoredRole | undefined {
    return this.store.roles.find((r) => r.id === id && r.deletedBy === null);
  }

  /** Helper test: tambah role langsung (mis. role sistem). */
  seed(data: {
    id?: string;
    name: string;
    isSystem?: boolean;
    permissionIds?: string[];
  }): StoredRole {
    const role: StoredRole = {
      id: data.id ?? this.store.nextId("role"),
      name: data.name,
      description: null,
      isSystem: data.isSystem ?? false,
      createdBy: "system",
      updatedBy: "system",
      deletedBy: null,
    };
    this.store.roles.push(role);
    for (const permissionId of data.permissionIds ?? []) {
      this.store.rolePermissions.push({
        id: this.store.nextId("rp"),
        roleId: role.id,
        permissionId,
        createdBy: "system",
        updatedBy: "system",
        deletedBy: null,
      });
    }
    return role;
  }

  async findById(id: string) {
    const row = this.row(id);
    return row ? this.hydrate(row) : null;
  }

  async findByName(name: string) {
    const row = this.store.roles.find(
      (r) => r.deletedBy === null && r.name.toLowerCase() === name.toLowerCase(),
    );
    return row ? this.hydrate(row) : null;
  }

  async list(query: RoleListQuery): Promise<Paginated<Role>> {
    const matching = this.store.roles
      .filter((r) => r.deletedBy === null)
      .filter((r) => !query.search || r.name.toLowerCase().includes(query.search.toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name));
    const page = matching.slice(offsetOf(query), offsetOf(query) + query.limit);
    return {
      items: await Promise.all(page.map((r) => this.hydrate(r))),
      total: matching.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(
    data: { name: string; description: string | null; isSystem?: boolean },
    actor: Actor,
  ) {
    const by = actorToAuditString(actor);
    const row: StoredRole = {
      id: this.store.nextId("role"),
      name: data.name,
      description: data.description,
      isSystem: data.isSystem ?? false,
      createdBy: by,
      updatedBy: by,
      deletedBy: null,
    };
    this.store.roles.push(row);
    return this.hydrate(row);
  }

  async update(id: string, patch: { name?: string; description?: string | null }, actor: Actor) {
    const row = this.row(id);
    if (!row) throw new Error("role not found");
    if (patch.name !== undefined) row.name = patch.name;
    if (patch.description !== undefined) row.description = patch.description;
    row.updatedBy = actorToAuditString(actor);
    return this.hydrate(row);
  }

  async softDelete(id: string, actor: Actor) {
    const row = this.row(id);
    if (!row) return;
    row.deletedBy = actorToAuditString(actor);
    row.updatedBy = row.deletedBy;
  }

  async replacePermissions(roleId: string, permissionIds: string[], actor: Actor) {
    const by = actorToAuditString(actor);
    const wanted = new Set(permissionIds);
    const current = this.store.rolePermissions.filter(
      (rp) => rp.roleId === roleId && rp.deletedBy === null,
    );
    for (const rp of current) {
      if (!wanted.has(rp.permissionId)) {
        rp.deletedBy = by;
        rp.updatedBy = by;
      }
    }
    const existing = new Set(current.map((rp) => rp.permissionId));
    for (const permissionId of permissionIds) {
      if (existing.has(permissionId)) continue;
      this.store.rolePermissions.push({
        id: this.store.nextId("rp"),
        roleId,
        permissionId,
        createdBy: by,
        updatedBy: by,
        deletedBy: null,
      });
    }
  }
}
