import type { PermissionCode } from "@khena/shared";
import type { AuditInfo } from "../shared/audit";
import { BusinessRuleError } from "../shared/errors";

export interface Role {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissionCodes: PermissionCode[];
  audit: AuditInfo;
}

/** Role sistem (mis. Owner) tidak boleh diubah atau dihapus lewat API. */
export function assertRoleEditable(role: Pick<Role, "isSystem">): void {
  if (role.isSystem) throw new BusinessRuleError("system role cannot be modified");
}
