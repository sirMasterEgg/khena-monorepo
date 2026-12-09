import type { StoredProduct } from "../fakes/in-memory-catalog-store";

/** Baris produk minimal untuk test yang hanya butuh keberadaan produk (hitung, relasi). */
export function fakeProduct(
  overrides: Partial<StoredProduct> & { categoryId: string },
): StoredProduct {
  const at = new Date("2026-01-01T00:00:00.000Z");
  return {
    id: crypto.randomUUID(),
    name: "Produk Uji",
    slug: `produk-${crypto.randomUUID().slice(0, 8)}`,
    baseSku: `SKU-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    description: "Deskripsi",
    materials: null,
    status: "published",
    weightGrams: 1000,
    lengthCm: null,
    widthCm: null,
    heightCm: null,
    minStockAlert: 0,
    createdAt: at,
    createdBy: "system",
    updatedAt: at,
    updatedBy: "system",
    deletedBy: null,
    ...overrides,
  };
}
