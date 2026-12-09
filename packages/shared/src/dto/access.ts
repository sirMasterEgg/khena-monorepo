import type { PermissionCode } from "../permissions";

export interface RoleRefDto {
  id: string;
  name: string;
}

/** Kolom audit yang selalu ikut di DTO entitas domain (00 §5.2). Waktu: ISO 8601 UTC. */
export interface AuditDto {
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface MeDto {
  id: string; // administrators.id
  name: string;
  email: string;
  role: RoleRefDto;
  permissions: PermissionCode[];
}

export interface AdministratorDto extends AuditDto {
  id: string;
  name: string;
  email: string;
  role: RoleRefDto;
}

export interface RoleDto extends AuditDto {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: PermissionCode[];
}

export interface PermissionDto {
  code: PermissionCode;
  module: string;
  action: string;
}

export interface CsrfTokenDto {
  csrfToken: string;
}
