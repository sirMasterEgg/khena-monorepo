/**
 * Read model storefront: query baca yang menggabungkan banyak tabel dan langsung mengembalikan
 * bentuk tampilan (bukan entitas domain). URL gambar TIDAK diisi di sini: use case membentuknya
 * lewat FileStorage.publicUrl. Hanya produk yang layak tayang yang dikembalikan.
 */
export const PUBLIC_PRODUCT_SORTS = [
  "newest",
  "price_asc",
  "price_desc",
  "name",
  "name_desc",
] as const;
export type PublicProductSort = (typeof PUBLIC_PRODUCT_SORTS)[number];

export interface PublicProductListQuery {
  /** Cocokkan sebagian nama produk. */
  search?: string;
  /** Slug room type (harus aktif). */
  roomSlug?: string;
  /** Slug kategori. */
  categorySlug?: string;
  /** Slug collection (hanya collection published). */
  collectionSlug?: string;
  /** Produk punya varian visible dengan warna ini. */
  colorId?: string;
  /** Batas harga bayar (varian visible termurah), rupiah. */
  minPrice?: number;
  maxPrice?: number;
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
  baseSku: string;
  name: string;
  category: PublicCategoryRow;
  imageKey: string | null;
  imageAlt: string | null;
  /** Harga varian visible termurah, dan harga coret varian yang sama. */
  price: number;
  compareAtPrice: number | null;
  /** Diskon varian termurah (0 kalau tidak ada). */
  discountPercent: number;
  /** Total stok varian visible. */
  stock: number;
  inStock: boolean;
}

export interface PublicVariantRow {
  id: string;
  sku: string;
  color: { id: string; name: string; hexCode: string; swatchKey: string | null } | null;
  price: number;
  compareAtPrice: number | null;
  discountPercent: number;
  stock: number;
}

export interface PublicImageRow {
  objectKey: string;
  altText: string | null;
  /** null = gambar umum produk. */
  variantId: string | null;
}

export interface PublicDimensionRow {
  width: number | null;
  depth: number | null;
  height: number | null;
  weight: number | null;
  imageKey: string | null;
}

export interface PublicProductDetailRow {
  id: string;
  slug: string;
  baseSku: string;
  name: string;
  description: string;
  materials: string | null;
  category: PublicCategoryRow;
  /** Dimensi produk (weight = berat produk) dan kardus (weight null kalau belum diisi). */
  productDimension: PublicDimensionRow;
  boxDimension: PublicDimensionRow;
  careInstructions: string[];
  /** Object key showcase media (terurut). */
  showcaseKeys: string[];
  variants: PublicVariantRow[];
  images: PublicImageRow[];
}

export interface PublicRoomTypeRow {
  id: string;
  name: string;
  slug: string;
  categories: PublicCategoryRow[];
}

export interface PublicCollectionRow {
  id: string;
  name: string;
  slug: string;
  coverKey: string | null;
  bannerKey: string | null;
  totalProducts: number;
  hasSoldOutProduct: boolean;
}

/** Cara mencari satu produk: base SKU (persis, uppercase), slug, atau id. */
export type PublicProductLookup =
  | { by: "baseSku"; value: string }
  | { by: "slug"; value: string }
  | { by: "id"; value: string };

export interface PublicCatalogQuery {
  listProducts(
    query: PublicProductListQuery,
  ): Promise<{ items: PublicProductRow[]; total: number }>;
  /** null kalau produk tidak ada atau tidak layak tayang. */
  getProduct(lookup: PublicProductLookup): Promise<PublicProductDetailRow | null>;
  /** Produk layak tayang dengan id ini; id yang tidak layak tayang dilewati. Urutan tidak dijamin. */
  listProductsByIds(ids: string[]): Promise<PublicProductRow[]>;
  /** Terkait: collection yang sama dulu, lalu kategori yang sama; maksimal `limit`. */
  listRelatedProducts(productId: string, limit: number): Promise<PublicProductRow[]>;
  /** Room type aktif + kategori published (paginasi per room type). */
  listRoomTypes(query: {
    roomSlug?: string;
    page: number;
    limit: number;
  }): Promise<{ items: PublicRoomTypeRow[]; total: number }>;
  /** Jumlah produk layak tayang per kategori published (kategori kosong bernilai 0), urut slug. */
  countProductsByCategory(): Promise<{ slug: string; count: number }[]>;
  listCollections(query: {
    page: number;
    limit: number;
  }): Promise<{ items: PublicCollectionRow[]; total: number }>;
}
