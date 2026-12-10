import type { ProductStatus } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Product, ProductWithCategory } from "./product";

export const PRODUCT_SORT_FIELDS = ["name", "createdAt", "status"] as const;
export type ProductSortField = (typeof PRODUCT_SORT_FIELDS)[number];

export interface ProductListQuery extends PageQuery {
  /** Cocokkan sebagian nama, slug, atau base SKU. */
  search?: string;
  categoryId?: string;
  status?: ProductStatus;
  /** Default: terbaru diubah dulu. */
  sort?: ProductSortField;
  order?: "asc" | "desc";
}

/** Lama: ProductStats. */
export interface ProductStats {
  totalProducts: number;
  /** Total stok semua varian aktif. */
  totalInventory: number;
  /** Jumlah produk yang total stoknya 0. */
  totalOutOfStock: number;
  totalPublished: number;
  totalDraft: number;
  totalScheduled: number;
  totalArchived: number;
}

/** Baris ringkas untuk daftar produk admin. `thumbnailKey` = object key gambar pertama. */
export interface ProductListRow {
  id: string;
  name: string;
  slug: string;
  baseSku: string;
  status: ProductStatus;
  category: { id: string; name: string };
  variantCount: number;
  totalStock: number;
  minPrice: number | null;
  maxPrice: number | null;
  thumbnailKey: string | null;
  updatedAt: Date;
  updatedBy: string;
}

export interface NewProduct {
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
  productDimensionMediaId?: string | null;
  boxWidthCm?: number | null;
  boxDepthCm?: number | null;
  boxHeightCm?: number | null;
  boxWeightGrams?: number | null;
  boxDimensionMediaId?: string | null;
  minStockAlert: number;
}

/** Semua query baca hanya mengembalikan baris yang belum di-soft delete. */
export interface ProductRepository {
  findById(id: string): Promise<ProductWithCategory | null>;
  findBySlug(slug: string): Promise<Product | null>;
  findByBaseSku(baseSku: string): Promise<Product | null>;
  list(query: ProductListQuery): Promise<Paginated<ProductListRow>>;
  create(data: NewProduct, actor: Actor): Promise<Product>;
  update(id: string, patch: Partial<Omit<NewProduct, "id">>, actor: Actor): Promise<Product>;
  softDelete(id: string, actor: Actor): Promise<void>;
  /** Semua produk aktif (untuk export CSV), urut nama lalu base SKU. */
  listAllActive(): Promise<ProductWithCategory[]>;
  stats(): Promise<ProductStats>;
  /** Id media showcase, urut sortOrder. */
  listMediaIds(productId: string): Promise<string[]>;
  /** Mengganti showcase: yang tidak ada di daftar di-soft delete, yang baru di-insert, urutan = indeks. */
  replaceMedia(
    productId: string,
    mediaIds: string[],
    newId: () => string,
    actor: Actor,
  ): Promise<void>;
  listCareInstructionIds(productId: string): Promise<string[]>;
  replaceCareInstructions(
    productId: string,
    careInstructionIds: string[],
    newId: () => string,
    actor: Actor,
  ): Promise<void>;
}
