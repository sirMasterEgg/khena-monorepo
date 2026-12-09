import type { PermissionCode } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { NewPermission, Permission } from "./permission";

export interface PermissionRepository {
  listAll(): Promise<Permission[]>;
  /** Urut berdasarkan code. */
  list(query: PageQuery): Promise<Paginated<Permission>>;
  findByCodes(codes: PermissionCode[]): Promise<Permission[]>;
  /** Mengembalikan jumlah baris yang benar-benar ditambahkan. */
  insertMissing(entries: NewPermission[], actor: Actor): Promise<number>;
  codesByRoleId(roleId: string): Promise<PermissionCode[]>;
}
