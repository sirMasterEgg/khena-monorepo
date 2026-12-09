import type { ProductStatus } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Product, ProductWithCategory } from "./product";

export interface ProductListQuery extends PageQuery {
  /** Cocokkan sebagian nama, slug, atau base SKU. */
  search?: string;
  categoryId?: string;
  status?: ProductStatus;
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
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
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
}
