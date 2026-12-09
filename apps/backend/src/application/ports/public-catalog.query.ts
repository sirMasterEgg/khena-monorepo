/**
 * Read model storefront: query baca yang menggabungkan banyak tabel dan langsung mengembalikan
 * bentuk tampilan (bukan entitas domain). URL gambar TIDAK diisi di sini: use case membentuknya
 * lewat FileStorage.publicUrl. Hanya produk yang layak tayang yang dikembalikan.
 */
export const PUBLIC_PRODUCT_SORTS = ["newest", "price_asc", "price_desc", "name"] as const;
export type PublicProductSort = (typeof PUBLIC_PRODUCT_SORTS)[number];

export interface PublicProductListQuery {
  /** Cocokkan sebagian nama produk. */
  search?: string;
  /** Slug kategori. */
  categorySlug?: string;
  sort: PublicProductSort;
  page: number;
  limit: number;
}

export interface PublicCategoryRow {
  id: string;
  name: string;
  slug: string;
}

export interface PublicProductRow {
  id: string;
  slug: string;
  name: string;
  category: PublicCategoryRow;
  imageKey: string | null;
  imageAlt: string | null;
  /** Harga varian visible termurah, dan harga coret varian yang sama. */
  price: number;
  compareAtPrice: number | null;
  inStock: boolean;
}

export interface PublicVariantRow {
  id: string;
  sku: string;
  color: { name: string; hexCode: string } | null;
  price: number;
  compareAtPrice: number | null;
  stock: number;
}

export interface PublicImageRow {
  objectKey: string;
  altText: string | null;
  /** null = gambar umum produk. */
  variantId: string | null;
}

export interface PublicProductDetailRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  materials: string | null;
  category: PublicCategoryRow;
  weightGrams: number;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  variants: PublicVariantRow[];
  images: PublicImageRow[];
}

export interface PublicCatalogQuery {
  listProducts(
    query: PublicProductListQuery,
  ): Promise<{ items: PublicProductRow[]; total: number }>;
  /** null kalau produk tidak ada atau tidak layak tayang. */
  getProductBySlug(slug: string): Promise<PublicProductDetailRow | null>;
}
