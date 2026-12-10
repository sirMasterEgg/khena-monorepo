import type { VariantVisibility } from "@khena/shared";
import { BusinessRuleError } from "../shared/errors";
import { SKU_PATTERN } from "./product";

export interface Variant {
  id: string;
  productId: string;
  sku: string;
  colorId: string | null;
  price: number;
  /** Dihitung dari price + discountPercent (computeCompareAtPrice); disimpan supaya query publik sederhana. */
  compareAtPrice: number | null;
  discountPercent: number | null;
  capitalPrice: number;
  marketplacePrice: number | null;
  visibility: VariantVisibility;
  sortOrder: number;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}

export interface VariantWithColor extends Variant {
  color: { id: string; name: string; hexCode: string } | null;
}

export const MAX_VARIANT_SKU_LENGTH = 64;
export const MAX_PRICE = 1_000_000_000;
export const MAX_VARIANTS_PER_PRODUCT = 50;

/** SKU varian harus diawali `<baseSku>-` dan memakai pola SKU yang sama. */
export function assertVariantSku(baseSku: string, sku: string): void {
  if (!sku.startsWith(`${baseSku}-`)) {
    throw new BusinessRuleError(`variant sku must start with ${baseSku}-`);
  }
  if (!SKU_PATTERN.test(sku) || sku.length > MAX_VARIANT_SKU_LENGTH) {
    throw new BusinessRuleError("invalid variant sku");
  }
}

export function assertNoDuplicateSkus(skus: readonly string[]): void {
  if (new Set(skus).size !== skus.length) {
    throw new BusinessRuleError("duplicate variant sku in request");
  }
}

/** Harga: rupiah bulat > 0, maksimal 1 miliar. */
export function assertValidPrice(price: number): void {
  if (!Number.isInteger(price) || price < 1 || price > MAX_PRICE) {
    throw new BusinessRuleError("invalid price");
  }
}

/** Diskon: kosong, atau integer 0..99. */
export function assertValidDiscountPercent(percent: number | null | undefined): void {
  if (percent === null || percent === undefined) return;
  if (!Number.isInteger(percent) || percent < 0 || percent > 99) {
    throw new BusinessRuleError("invalid discount percent");
  }
}

/** Harga modal: rupiah bulat >= 0. Harga marketplace: kosong atau rupiah bulat > 0. */
export function assertValidCapitalPrice(price: number): void {
  if (!Number.isInteger(price) || price < 0 || price > MAX_PRICE) {
    throw new BusinessRuleError("invalid capital price");
  }
}

export function assertValidMarketplacePrice(price: number | null | undefined): void {
  if (price === null || price === undefined) return;
  if (!Number.isInteger(price) || price < 1 || price > MAX_PRICE) {
    throw new BusinessRuleError("invalid marketplace price");
  }
}

/**
 * Harga coret = harga sebelum diskon. `price` adalah harga yang dibayar, jadi
 * compareAt = price / (1 - diskon). Tanpa diskon (0/null) tidak ada harga coret.
 */
export function computeCompareAtPrice(
  price: number,
  discountPercent: number | null,
): number | null {
  if (!discountPercent || discountPercent <= 0) return null;
  return Math.round((price * 100) / (100 - discountPercent));
}
