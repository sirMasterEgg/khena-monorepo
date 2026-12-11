import type { AdministratorDto, AuditDto, MeDto, PermissionDto, RoleDto } from "@khena/shared";
import type { Administrator, RoleRef } from "../../domain/access/administrator";
import type { Permission } from "../../domain/access/permission";
import type { Role } from "../../domain/access/role";
import type { AuditInfo } from "../../domain/shared/audit";
import type { CurrentAdmin } from "./current-admin";

export function toAuditDto(audit: AuditInfo): AuditDto {
  return {
    createdAt: audit.createdAt.toISOString(),
    createdBy: audit.createdBy,
    updatedAt: audit.updatedAt.toISOString(),
    updatedBy: audit.updatedBy,
  };
}

export function toAdministratorDto(administrator: Administrator, role: RoleRef): AdministratorDto {
  return {
    id: administrator.id,
    name: administrator.name,
    email: administrator.email,
    role: { id: role.id, name: role.name },
    ...toAuditDto(administrator.audit),
  };
}

export function toRoleDto(role: Role): RoleDto {
  return {
    id: role.id,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    permissions: role.permissionCodes,
    ...toAuditDto(role.audit),
  };
}

export function toPermissionDto(permission: Permission): PermissionDto {
  return { code: permission.code, module: permission.module, action: permission.action };
}

export function toMeDto(current: Pick<CurrentAdmin, "administrator" | "permissions">): MeDto {
  const { administrator } = current;
  return {
    id: administrator.id,
    name: administrator.name,
    email: administrator.email,
    role: { id: administrator.role.id, name: administrator.role.name },
    permissions: current.permissions,
  };
}
