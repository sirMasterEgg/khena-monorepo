import type { PermissionCode } from "@khena/shared";
import type { AdministratorWithRole } from "../../domain/access/administrator";

/** Admin yang sedang login: sesi better-auth valid + administrator aktif + permission role-nya. */
export interface CurrentAdmin {
  sessionId: string;
  administrator: AdministratorWithRole;
  permissions: PermissionCode[];
}
