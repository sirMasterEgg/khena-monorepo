import type { PermissionCode } from "@khena/shared";
import { ALL_PERMISSION_CODES } from "@khena/shared";
import {
  IconBox,
  IconBriefcase,
  IconFileText,
  IconFolderOpen,
  IconHome,
  IconList,
  IconListCheck,
  IconMail,
  IconPalette,
  IconPercentage,
  IconPhoto,
  IconReceipt,
  IconSend,
  IconSettings,
  IconShoppingCart,
  IconTruck,
  IconUsers,
} from "@tabler/icons-react";
import type { ComponentType } from "react";
import { canAny } from "../../domain/access/permission";

/** Permission modul yang belum didaftarkan di PERMISSION_REGISTRY (dibuat instruksi 11–16). */
export type FuturePermission =
  | "dashboard.read"
  | "pos.create"
  | "order.create"
  | "collection.read"
  | "job.read"
  | "applicant.read"
  | "page.read"
  | "media.read"
  | "delivery.read"
  | "customer.read"
  | "discount.read"
  | "supplier.read"
  | "purchase_order.read"
  | "marketplace.read"
  | "inquiry.read"
  | "newsletter.read";

export interface NavItem {
  label: string;
  icon: ComponentType<{ size?: number | string }>;
  path: string;
  /** Salah satu cukup. Kosong = semua admin yang login. */
  permissions: (PermissionCode | FuturePermission)[];
}

export interface NavSection {
  group: string | null;
  items: NavItem[];
}

/** Semua grup dan item menu persis backpanel lama (label, ikon, urutan). */
export const NAV_SECTIONS: NavSection[] = [
  {
    group: null,
    items: [
      { label: "Dashboard", icon: IconHome, path: "/", permissions: ["dashboard.read"] },
      { label: "Point of Sale", icon: IconShoppingCart, path: "/pos", permissions: ["pos.create"] },
      {
        label: "Order Sales",
        icon: IconReceipt,
        path: "/order-sales",
        permissions: ["order.create"],
      },
    ],
  },
  {
    group: "CONTENT",
    items: [
      { label: "Products", icon: IconBox, path: "/products", permissions: ["product.read"] },
      {
        label: "Collections",
        icon: IconFolderOpen,
        path: "/collections",
        permissions: ["collection.read"],
      },
      { label: "Categories", icon: IconList, path: "/categories", permissions: ["category.read"] },
      { label: "Jobs", icon: IconBriefcase, path: "/jobs", permissions: ["job.read"] },
      {
        label: "Applications",
        icon: IconFileText,
        path: "/applications",
        permissions: ["applicant.read"],
      },
      { label: "Pages", icon: IconFileText, path: "/pages", permissions: ["page.read"] },
      { label: "Media Library", icon: IconPhoto, path: "/media", permissions: ["media.read"] },
      { label: "Color", icon: IconPalette, path: "/color", permissions: ["color.read"] },
    ],
  },
  {
    group: "SALES",
    items: [
      { label: "Orders", icon: IconReceipt, path: "/orders", permissions: ["order.read"] },
      { label: "Deliveries", icon: IconTruck, path: "/deliveries", permissions: ["delivery.read"] },
      { label: "Customers", icon: IconUsers, path: "/customers", permissions: ["customer.read"] },
      {
        label: "Discounts",
        icon: IconPercentage,
        path: "/discounts",
        permissions: ["discount.read"],
      },
      { label: "Stocks", icon: IconListCheck, path: "/stocks", permissions: ["stock.read"] },
      {
        label: "Purchasing",
        icon: IconShoppingCart,
        path: "/purchasing",
        permissions: ["supplier.read", "purchase_order.read"],
      },
      {
        label: "Marketplaces",
        icon: IconFolderOpen,
        path: "/marketplaces",
        permissions: ["marketplace.read"],
      },
    ],
  },
  {
    group: "COMMUNICATION",
    items: [
      {
        label: "Contact Messages",
        icon: IconMail,
        path: "/messages",
        permissions: ["inquiry.read"],
      },
      {
        label: "Newsletter",
        icon: IconSend,
        path: "/newsletter",
        permissions: ["newsletter.read"],
      },
    ],
  },
  {
    group: "SETTING",
    items: [
      { label: "General", icon: IconSettings, path: "/settings/general", permissions: [] },
      { label: "Payments", icon: IconReceipt, path: "/settings/payments", permissions: [] },
      {
        label: "Integrations",
        icon: IconShoppingCart,
        path: "/settings/integrations",
        permissions: [],
      },
      { label: "Shipping & Returns", icon: IconTruck, path: "/settings/shipping", permissions: [] },
      {
        label: "Users & Roles",
        icon: IconUsers,
        path: "/settings/users",
        permissions: ["administrator.read", "role.read"],
      },
    ],
  },
];

const REGISTERED = new Set<string>(ALL_PERMISSION_CODES);

/**
 * Menu tampil kalau tanpa permission, ATAU salah satu permission-nya dimiliki admin.
 * Permission yang belum terdaftar (modul belum dibangun) tidak bisa dicek, jadi item yang HANYA
 * memakai permission semacam itu tetap tampil dan mengarah ke halaman placeholder.
 */
export function canSeeNavItem(item: NavItem, permissions: readonly PermissionCode[]): boolean {
  if (item.permissions.length === 0) return true;
  const registered = item.permissions.filter((code): code is PermissionCode =>
    REGISTERED.has(code),
  );
  if (registered.length === 0) return true;
  return canAny(permissions, registered);
}
