import type { Administrator, AdministratorWithRole } from "../../src/domain/access/administrator";
import type {
  AdministratorListQuery,
  AdministratorPatch,
  AdministratorRepository,
  NewAdministrator,
} from "../../src/domain/access/administrator.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { offsetOf, type Paginated } from "../../src/domain/shared/pagination";
import type { InMemoryAccessStore, StoredAdministrator } from "./in-memory-access-store";

export class InMemoryAdministratorRepository implements AdministratorRepository {
  constructor(private readonly store: InMemoryAccessStore) {}

  private toAdministrator(row: StoredAdministrator): Administrator {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      roleId: row.roleId,
      authUserId: row.authUserId,
      audit: {
        createdAt: this.store.at,
        createdBy: row.createdBy,
        updatedAt: this.store.at,
        updatedBy: row.updatedBy,
      },
    };
  }

  private withRole(row: StoredAdministrator): AdministratorWithRole {
    const role = this.store.roles.find((r) => r.id === row.roleId);
    if (!role) throw new Error("role missing for administrator");
    return { ...this.toAdministrator(row), role: { id: role.id, name: role.name } };
  }

  private active(): StoredAdministrator[] {
    return this.store.administrators.filter((a) => a.deletedBy === null);
  }

  /** Helper test: tambah administrator + akun login langsung. */
  seed(data: { id?: string; name: string; email: string; roleId: string }): StoredAdministrator {
    const authUserId = this.store.nextId("login");
    this.store.logins.push({
      id: authUserId,
      name: data.name,
      email: data.email,
      passwordHash: "hashed:seed",
      sessions: 1,
    });
    const row: StoredAdministrator = {
      id: data.id ?? this.store.nextId("admin"),
      name: data.name,
      email: data.email,
      roleId: data.roleId,
      authUserId,
      createdBy: "system",
      updatedBy: "system",
      deletedBy: null,
    };
    this.store.administrators.push(row);
    return row;
  }

  async findById(id: string) {
    const row = this.active().find((a) => a.id === id);
    return row ? this.withRole(row) : null;
  }

  async findByIds(ids: string[]) {
    return this.active()
      .filter((a) => ids.includes(a.id))
      .map((a) => this.toAdministrator(a));
  }

  async findByEmail(email: string) {
    const row = this.active().find((a) => a.email === email);
    return row ? this.withRole(row) : null;
  }

  async findActiveByAuthUserId(authUserId: string) {
    const row = this.active().find((a) => a.authUserId === authUserId);
    return row ? this.withRole(row) : null;
  }

  async list(query: AdministratorListQuery): Promise<Paginated<AdministratorWithRole>> {
    const search = query.search?.toLowerCase();
    const matching = this.active()
      .filter((a) => !query.roleId || a.roleId === query.roleId)
      .filter(
        (a) =>
          !search ||
          a.name.toLowerCase().includes(search) ||
          a.email.toLowerCase().includes(search),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      items: matching
        .slice(offsetOf(query), offsetOf(query) + query.limit)
        .map((a) => this.withRole(a)),
      total: matching.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewAdministrator, actor: Actor) {
    const by = actorToAuditString(actor);
    const row: StoredAdministrator = {
      id: this.store.nextId("admin"),
      ...data,
      createdBy: by,
      updatedBy: by,
      deletedBy: null,
    };
    this.store.administrators.push(row);
    return this.toAdministrator(row);
  }

  async update(id: string, patch: AdministratorPatch, actor: Actor) {
    const row = this.active().find((a) => a.id === id);
    if (!row) throw new Error("administrator not found");
    Object.assign(row, patch);
    row.updatedBy = actorToAuditString(actor);
    return this.toAdministrator(row);
  }

  async softDelete(id: string, actor: Actor) {
    const row = this.active().find((a) => a.id === id);
    if (!row) return;
    row.deletedBy = actorToAuditString(actor);
    row.updatedBy = row.deletedBy;
  }

  async countByRoleId(roleId: string) {
    return this.active().filter((a) => a.roleId === roleId).length;
  }
}
