import type { PermissionCode } from "@khena/shared";
import { can } from "../../domain/access/permission";
import { useSession } from "../stores/session.store";

/** Cek izin user yang sedang login untuk menyembunyikan/menonaktifkan aksi di UI. */
export function usePermissions() {
  const permissions = useSession((state) => state.me?.permissions ?? []);
  return { can: (code: PermissionCode) => can(permissions, code) };
}
