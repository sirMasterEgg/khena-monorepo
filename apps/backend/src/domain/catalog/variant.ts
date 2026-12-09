import type { VariantVisibility } from "@khena/shared";
import { BusinessRuleError } from "../shared/errors";
import { SKU_PATTERN } from "./product";

export interface Variant {
  id: string;
  productId: string;
  sku: string;
  colorId: string | null;
  price: number;
  compareAtPrice: number | null;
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

/** Harga coret: kosong, atau lebih besar dari harga yang dibayar. */
export function assertValidCompareAtPrice(price: number, compareAtPrice: number | null): void {
  if (compareAtPrice === null) return;
  if (!Number.isInteger(compareAtPrice) || compareAtPrice <= price || compareAtPrice > MAX_PRICE) {
    throw new BusinessRuleError("compare at price must be greater than price");
  }
}
