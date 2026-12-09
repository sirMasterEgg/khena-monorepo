import type { PermissionCode } from "@khena/shared";

export interface Permission {
  id: string;
  code: PermissionCode;
  module: string;
  action: string;
}

export interface NewPermission {
  code: PermissionCode;
  module: string;
  action: string;
}
