import type { AuditInfo } from "../shared/audit";

export interface RoleRef {
  id: string;
  name: string;
}

export interface Administrator {
  id: string;
  name: string;
  email: string;
  roleId: string;
  /** Akun login better-auth admin. null hanya untuk admin yang sudah dihapus. */
  authUserId: string | null;
  audit: AuditInfo;
}

export interface AdministratorWithRole extends Administrator {
  role: RoleRef;
}

/**
 * Email administrator disimpan lowercase. better-auth mencari user saat sign-in
 * dengan email.toLowerCase(), jadi email berhuruf besar tidak akan pernah bisa login.
 */
export function normalizeAdminEmail(email: string): string {
  return email.trim().toLowerCase();
}
