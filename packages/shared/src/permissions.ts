/**
 * Registry permission RBAC. Sumber kebenaran tunggal:
 * - backend menyinkronkan isinya ke tabel `permissions` setiap start,
 * - backend memakai PermissionCode di macro requirePermission,
 * - webadmin memakai PermissionCode untuk menampilkan/menyembunyikan menu & tombol.
 *
 * Menambah modul = menambah key di sini (instruksi lanjutan). JANGAN menghapus
 * atau mengganti nama kode yang sudah ada tanpa izin owner.
 */
export const PERMISSION_REGISTRY = {
  category: ["create", "read", "update", "delete"],
  color: ["create", "read", "update", "delete"],
  product: ["create", "read", "update", "delete"],
  stock: ["create", "read"],
  order: ["create", "read", "update"],
  role: ["create", "read", "update", "delete"],
  administrator: ["create", "read", "update", "delete"],
  permission: ["read"],
  room_type: ["create", "read", "update", "delete"],
  finish: ["create", "read", "update", "delete"],
  collection: ["create", "read", "update", "delete"],
  media: ["create", "read", "update", "delete"],
  care_instruction: ["create", "read", "update", "delete"],
  supplier: ["create", "read", "update", "delete"],
  purchase_order: ["create", "read", "update", "delete"],
  customer: ["create", "read", "update"],
  discount: ["create", "read", "update", "delete"],
  pos: ["create", "read"],
  delivery: ["read"],
  marketplace: ["create", "read", "delete"],
  page: ["create", "read", "update"],
  job: ["create", "read", "update", "delete"],
  department: ["read", "create", "update", "delete"],
  employment_type: ["read", "create", "update", "delete"],
  applicant: ["read", "delete"],
  inquiry: ["read", "update", "delete"],
  lead: ["read", "delete"],
  newsletter: ["read", "delete"],
  dashboard: ["read"],
} as const;

type Registry = typeof PERMISSION_REGISTRY;
export type PermissionModule = keyof Registry;
export type PermissionCode = {
  [M in PermissionModule]: `${M}.${Registry[M][number]}`;
}[PermissionModule];

/** Semua kode permission, mis. ["category.create", ...]. */
export const ALL_PERMISSION_CODES: PermissionCode[] = (
  Object.entries(PERMISSION_REGISTRY) as [PermissionModule, readonly string[]][]
).flatMap(([module, actions]) => actions.map((action) => `${module}.${action}` as PermissionCode));

export function isPermissionCode(value: string): value is PermissionCode {
  return (ALL_PERMISSION_CODES as string[]).includes(value);
}
