import { isPermissionCode, type PermissionCode } from "@khena/shared";
import type { PermissionRepository } from "../../domain/access/permission.repository";
import { BusinessRuleError } from "../../domain/shared/errors";

/**
 * Ubah daftar kode permission dari input menjadi id permission di DB.
 * Kode yang tidak ada di registry (atau belum tersinkron ke DB) ditolak.
 */
export async function resolvePermissionIds(
  permissions: PermissionRepository,
  codes: string[],
): Promise<string[]> {
  const unique = [...new Set(codes)];
  const known: PermissionCode[] = [];
  for (const code of unique) {
    if (!isPermissionCode(code)) throw new BusinessRuleError(`unknown permission: ${code}`);
    known.push(code);
  }
  const found = await permissions.findByCodes(known);
  const byCode = new Map(found.map((p) => [p.code, p.id]));
  return known.map((code) => {
    const id = byCode.get(code);
    if (!id) throw new BusinessRuleError(`unknown permission: ${code}`);
    return id;
  });
}
