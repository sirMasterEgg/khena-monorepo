import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Role } from "./role";

export interface RoleListQuery extends PageQuery {
  search?: string;
}

export interface RoleRepository {
  findById(id: string): Promise<Role | null>;
  /** Pencarian nama tidak membedakan huruf besar/kecil. */
  findByName(name: string): Promise<Role | null>;
  list(query: RoleListQuery): Promise<Paginated<Role>>;
  /**
   * Membuat role tanpa permission; isi permission lewat replacePermissions.
   * `isSystem` hanya dipakai seeder (role Owner); use case biasa selalu membuat role non-sistem.
   */
  create(
    data: { name: string; description: string | null; isSystem?: boolean },
    actor: Actor,
  ): Promise<Role>;
  update(
    id: string,
    patch: { name?: string; description?: string | null },
    actor: Actor,
  ): Promise<Role>;
  softDelete(id: string, actor: Actor): Promise<void>;
  /** Soft delete relasi yang dicabut, insert yang baru, biarkan yang tetap. */
  replacePermissions(roleId: string, permissionIds: string[], actor: Actor): Promise<void>;
}
