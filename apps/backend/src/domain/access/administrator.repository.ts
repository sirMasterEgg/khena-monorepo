import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Administrator, AdministratorWithRole } from "./administrator";

export interface AdministratorListQuery extends PageQuery {
  /** Cocokkan sebagian nama atau email (case-insensitive). */
  search?: string;
  roleId?: string;
}

export interface NewAdministrator {
  name: string;
  email: string;
  roleId: string;
  authUserId: string;
}

export interface AdministratorPatch {
  name?: string;
  email?: string;
  roleId?: string;
}

/** Semua query baca hanya mengembalikan baris yang belum di-soft delete. */
export interface AdministratorRepository {
  findById(id: string): Promise<AdministratorWithRole | null>;
  /** Id yang tidak ada (atau sudah dihapus) dilewati. */
  findByIds(ids: string[]): Promise<Administrator[]>;
  findByEmail(email: string): Promise<AdministratorWithRole | null>;
  /** Administrator aktif yang tertaut ke akun login better-auth admin ini. */
  findActiveByAuthUserId(authUserId: string): Promise<AdministratorWithRole | null>;
  list(query: AdministratorListQuery): Promise<Paginated<AdministratorWithRole>>;
  create(data: NewAdministrator, actor: Actor): Promise<Administrator>;
  update(id: string, patch: AdministratorPatch, actor: Actor): Promise<Administrator>;
  softDelete(id: string, actor: Actor): Promise<void>;
  countByRoleId(roleId: string): Promise<number>;
}
