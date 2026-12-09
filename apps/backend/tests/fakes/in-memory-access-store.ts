import type { PermissionCode } from "@khena/shared";

export interface StoredAudit {
  createdBy: string;
  updatedBy: string;
  deletedBy: string | null;
}

export interface StoredRole extends StoredAudit {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
}
export interface StoredPermission extends StoredAudit {
  id: string;
  code: PermissionCode;
  module: string;
  action: string;
}
export interface StoredRolePermission extends StoredAudit {
  id: string;
  roleId: string;
  permissionId: string;
}
export interface StoredAdministrator extends StoredAudit {
  id: string;
  name: string;
  email: string;
  roleId: string;
  authUserId: string | null;
}
export interface StoredLogin {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  sessions: number;
}

/**
 * Data bersama untuk semua fake repository modul akses, supaya relasi (role ↔ permission ↔
 * administrator) konsisten tanpa database. Baris yang di-soft delete tetap disimpan (`deletedBy`
 * terisi) supaya test bisa memeriksa jejak audit.
 */
export class InMemoryAccessStore {
  readonly roles: StoredRole[] = [];
  readonly permissions: StoredPermission[] = [];
  readonly rolePermissions: StoredRolePermission[] = [];
  readonly administrators: StoredAdministrator[] = [];
  readonly logins: StoredLogin[] = [];
  readonly at = new Date("2026-01-01T00:00:00.000Z");

  /** UUID sungguhan, karena controller memvalidasi format uuid pada parameter :id. */
  nextId(_prefix: string): string {
    return crypto.randomUUID();
  }
}
