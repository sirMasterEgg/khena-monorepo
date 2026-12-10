import type { DiscountTarget } from "@khena/shared";

/** Label tiap `appliesToType`, untuk Select dan kolom tabel (teks persis backpanel lama). */
export const APPLIES_TO_LABELS: Record<DiscountTarget, string> = {
  all_products: "All products",
  vip_customer: "VIP customers",
  newsletter_subscribers: "Newsletter subscribers",
  orders_over_10_million: "Orders > Rp 10.000.000",
  collection: "Collection",
  product: "Product",
  category: "Category",
  customer: "Customer",
};

/** Sasaran entitas: `appliesToId` wajib. Sasaran scope: `appliesToId` harus kosong. */
export type DiscountEntityTarget = "collection" | "product" | "category" | "customer";

const ENTITY_TARGETS: readonly DiscountTarget[] = ["collection", "product", "category", "customer"];

export function isEntityTarget(target: DiscountTarget): target is DiscountEntityTarget {
  return ENTITY_TARGETS.includes(target);
}
