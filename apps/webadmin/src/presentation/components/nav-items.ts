import type { PermissionCode } from "@khena/shared";
import {
  IconBox,
  IconBriefcase,
  IconDroplet,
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
  IconSitemap,
  IconTruck,
  IconUsers,
} from "@tabler/icons-react";
import type { ComponentType } from "react";
import { canAny } from "../../domain/access/permission";

export interface NavItem {
  label: string;
  icon: ComponentType<{ size?: number | string }>;
  path: string;
  /** Salah satu cukup. Kosong = semua admin yang login. */
  permissions: PermissionCode[];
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
        label: "Departments & Types",
        icon: IconSitemap,
        path: "/jobs/references",
        // Sama dengan izin route-nya (K57): menu yang berakhir "Access denied" tidak ditampilkan.
        permissions: ["department.read"],
      },
      {
        label: "Applications",
        icon: IconFileText,
        path: "/applications",
        permissions: ["applicant.read"],
      },
      { label: "Pages", icon: IconFileText, path: "/pages", permissions: ["page.read"] },
      { label: "Media Library", icon: IconPhoto, path: "/media", permissions: ["media.read"] },
      { label: "Color", icon: IconPalette, path: "/color", permissions: ["color.read"] },
      {
        label: "Care Instructions",
        icon: IconDroplet,
        path: "/care-instructions",
        permissions: ["care_instruction.read"],
      },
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
        permissions: ["purchase_order.read"],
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
    // Satu item saja (K36); tab-tabnya ada di SettingsPage.
    items: [{ label: "Settings", icon: IconSettings, path: "/settings", permissions: [] }],
  },
];

/** Menu tampil kalau tanpa permission, ATAU salah satu permission-nya dimiliki admin. */
export function canSeeNavItem(item: NavItem, permissions: readonly PermissionCode[]): boolean {
  if (item.permissions.length === 0) return true;
  return canAny(permissions, item.permissions);
}

/**
 * Tujuan beranda untuk admin tanpa dashboard (K41): menu sidebar pertama yang punya permission dan
 * boleh dilihat. Item tanpa permission (Settings) dilewati karena bukan modul kerja.
 */
export function firstAccessibleNavPath(permissions: readonly PermissionCode[]): string | undefined {
  return NAV_SECTIONS.flatMap((section) => section.items).find(
    (item) => item.permissions.length > 0 && canSeeNavItem(item, permissions),
  )?.path;
}
