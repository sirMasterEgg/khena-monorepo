import type { PermissionCode } from "@khena/shared";

/** Apakah daftar permission memuat kode ini. Backend tetap penjaga utama (403). */
export function can(permissions: readonly PermissionCode[], code: PermissionCode): boolean {
  return permissions.includes(code);
}

export function canAny(
  permissions: readonly PermissionCode[],
  codes: readonly PermissionCode[],
): boolean {
  return codes.some((code) => permissions.includes(code));
}
