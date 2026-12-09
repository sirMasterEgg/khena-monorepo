import type { PermissionCode } from "@khena/shared";

export interface NavItem {
  label: string;
  to: string;
  /** Menu tampil kalau admin punya SALAH SATU permission ini. Kosong = semua yang login. */
  permissions: PermissionCode[];
}

/** Menu navigasi. Item ditambah seiring halaman modul dibuat. */
export const NAV_ITEMS: NavItem[] = [
  { label: "Beranda", to: "/", permissions: [] },
  { label: "Kategori", to: "/categories", permissions: ["category.read"] },
  { label: "Warna", to: "/colors", permissions: ["color.read"] },
  { label: "Produk", to: "/products", permissions: ["product.read"] },
  { label: "Order", to: "/orders", permissions: ["order.read"] },
  { label: "Role & permission", to: "/settings/roles", permissions: ["role.read"] },
  { label: "Administrator", to: "/settings/administrators", permissions: ["administrator.read"] },
];
