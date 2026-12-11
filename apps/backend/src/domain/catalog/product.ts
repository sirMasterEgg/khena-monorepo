import type { ProductStatus, VariantVisibility } from "@khena/shared";
import { BusinessRuleError } from "../shared/errors";

export interface Product {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  baseSku: string;
  description: string;
  materials: string | null;
  status: ProductStatus;
  weightGrams: number;
  depthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  productDimensionMediaId: string | null;
  boxWidthCm: number | null;
  boxDepthCm: number | null;
  boxHeightCm: number | null;
  /** Berat dus. Kalau terisi, dipakai untuk ongkir menggantikan weightGrams. */
  boxWeightGrams: number | null;
  boxDimensionMediaId: string | null;
  minStockAlert: number;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}

export interface ProductWithCategory extends Product {
  category: { id: string; name: string };
}

export const SKU_PATTERN = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;
export const MAX_BASE_SKU_LENGTH = 40;
export const MAX_PRODUCT_NAME_LENGTH = 200;
export const MAX_WEIGHT_GRAMS = 1_000_000;

/** SKU selalu huruf besar: input di-uppercase dulu sebelum dicek. */
export function normalizeSku(sku: string): string {
  return sku.trim().toUpperCase();
}

export function assertValidBaseSku(baseSku: string): void {
  if (!SKU_PATTERN.test(baseSku) || baseSku.length > MAX_BASE_SKU_LENGTH) {
    throw new BusinessRuleError("invalid base sku");
  }
}

/** Nama (sudah di-trim) wajib terisi. */
export function assertValidProductName(name: string): void {
  if (name.length === 0 || name.length > MAX_PRODUCT_NAME_LENGTH) {
    throw new BusinessRuleError("invalid product name");
  }
}

export function assertValidWeight(weightGrams: number): void {
  if (!Number.isInteger(weightGrams) || weightGrams < 1 || weightGrams > MAX_WEIGHT_GRAMS) {
    throw new BusinessRuleError("invalid weight");
  }
}

/** Produk `published` wajib punya ≥ 1 varian `visible` yang aktif. */
export function assertPublishable(variants: readonly { visibility: VariantVisibility }[]): void {
  if (!variants.some((variant) => variant.visibility === "visible")) {
    throw new BusinessRuleError("published product requires a visible variant");
  }
}

/** Dimensi (cm): kosong, atau integer 1..100.000. */
export function assertValidDimension(value: number | null | undefined): void {
  if (value === null || value === undefined) return;
  if (!Number.isInteger(value) || value < 1 || value > 100_000) {
    throw new BusinessRuleError("invalid dimension");
  }
}

/** Ambang peringatan stok minimum: integer 0..1.000.000. */
export function assertValidMinStockAlert(value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > 1_000_000) {
    throw new BusinessRuleError("invalid min stock alert");
  }
}
