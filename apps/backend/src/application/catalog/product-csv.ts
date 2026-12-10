import type { FileStorage } from "../ports/file-storage.port";

/**
 * Kolom CSV export/import produk. Urutan dan nama sama dengan backend lama (satu baris per varian,
 * produk dikelompokkan lewat `baseSku`).
 */
export const PRODUCT_CSV_COLUMNS = [
  "productName",
  "baseSku",
  "categoryName",
  "collectionSlug",
  "status",
  "description",
  "materialInformation",
  "lowStockAlert",
  "careInstructions",
  "productDimensionWidth",
  "productDimensionDepth",
  "productDimensionHeight",
  "productDimensionWeight",
  "productDimensionImageUrl",
  "boxDimensionWidth",
  "boxDimensionDepth",
  "boxDimensionHeight",
  "boxDimensionWeight",
  "boxDimensionImageUrl",
  "mediaUrls",
  "variantSku",
  "variantColor",
  "variantVisibility",
  "variantPrice",
  "variantCapitalPrice",
  "variantDiscountPercent",
  "variantMarketplacePrice",
  "variantInitialStock",
  "variantImageUrls",
] as const;

export type ProductCsvColumn = (typeof PRODUCT_CSV_COLUMNS)[number];

/** Kolom yang boleh tidak ada di header; sisanya wajib ada. */
export const OPTIONAL_PRODUCT_CSV_COLUMNS: ReadonlySet<string> = new Set([
  "collectionSlug",
  "description",
  "lowStockAlert",
  "variantDiscountPercent",
  "variantMarketplacePrice",
]);

/** Pemisah daftar di dalam satu sel (care instruction, URL). */
export const CSV_LIST_SEPARATOR = ";";

export function splitCsvList(cell: string | undefined): string[] {
  return (cell ?? "")
    .split(CSV_LIST_SEPARATOR)
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Object key dari URL publik storage, atau null kalau URL bukan milik storage ini. */
export function objectKeyFromUrl(storage: FileStorage, url: string): string | null {
  const prefix = storage.publicUrl("");
  const trimmed = url.trim();
  return trimmed.startsWith(prefix) && trimmed.length > prefix.length
    ? trimmed.slice(prefix.length)
    : null;
}

/** Nama warna di CSV: `Nama` atau `Nama|Finish`. */
export function colorCsvKey(name: string, finishName: string | null | undefined): string {
  return finishName ? `${name}|${finishName}` : name;
}
