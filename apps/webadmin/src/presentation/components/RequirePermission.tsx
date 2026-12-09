import type { PermissionCode } from "@khena/shared";
import type { ReactNode } from "react";
import { can } from "../../domain/access/permission";
import { ForbiddenPage } from "../pages/errors/ForbiddenPage";
import { useSession } from "../stores/session.store";

/** Halaman: tanpa permission → halaman 403. */
export function RequirePermission({
  code,
  children,
}: {
  code: PermissionCode;
  children: ReactNode;
}) {
  const permissions = useSession((state) => state.me?.permissions ?? []);
  return can(permissions, code) ? <>{children}</> : <ForbiddenPage />;
}

/** Elemen kecil (tombol aksi): disembunyikan kalau tidak ada permission. */
export function IfCan({ code, children }: { code: PermissionCode; children: ReactNode }) {
  const permissions = useSession((state) => state.me?.permissions ?? []);
  return can(permissions, code) ? <>{children}</> : null;
}
