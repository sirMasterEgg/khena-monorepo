import type { CatalogCategory, CatalogCollection } from "../../domain/entities/catalog";
import type { CollectionSummary } from "../../domain/entities/collection-summary";
import type { FeaturedProduct } from "../../domain/entities/featured-product";
import type { LandingContent } from "../../domain/entities/landing-content";
import type { PageMeta } from "../../domain/entities/pagination";
import type { ProductDetail } from "../../domain/entities/product-detail";
import type { ProductSummary } from "../../domain/entities/product-summary";
import type {
  ProductCatalogOrderDir,
  ProductCatalogSort,
} from "../../domain/services/product-sort";

export interface ProductCatalogQuery {
  search?: string;
  /** Slug kategori. */
  category?: string;
  /** Slug koleksi. */
  collection?: string;
  sort?: ProductCatalogSort;
  orderDir?: ProductCatalogOrderDir;
  page?: number;
  limit?: number;
}

export interface ProductCatalogPage {
  items: ProductSummary[];
  meta: PageMeta;
}

/** Katalog produk `/shop`: filter, sort, dan paginasi dikerjakan backend lewat query param. */
export interface ProductCatalogRepository {
  list(query: ProductCatalogQuery): Promise<ProductCatalogPage>;
}

/** Kategori dan koleksi untuk filter bar `/shop` dan halaman `/categories`. Tidak pernah melempar. */
export interface CatalogTaxonomyRepository {
  getCategories(): Promise<CatalogCategory[]>;
  getCollections(): Promise<CatalogCollection[]>;
  /** Jumlah produk published per slug kategori; kategori yang gagal dihitung bernilai 0. */
  countProductsByCategory(slugs: string[]): Promise<Record<string, number>>;
}

export interface CollectionCatalogQuery {
  page?: number;
  limit?: number;
}

export interface CollectionCatalogPage {
  items: CollectionSummary[];
  meta: PageMeta;
}

/** Daftar koleksi published untuk `/collections` dan carousel landing. */
export interface CollectionCatalogRepository {
  list(query: CollectionCatalogQuery): Promise<CollectionCatalogPage>;
}

/** Konten landing dari CMS. Tidak pernah melempar: gagal berarti memakai fallback. */
export interface LandingContentRepository {
  get(): Promise<LandingContent>;
}

export interface FeaturedProductRepository {
  getByIds(ids: string[]): Promise<FeaturedProduct[]>;
}

export interface ProductDetailRepository {
  /** `sku` adalah base SKU. `null` bila produk tidak ada atau tidak tayang (404). */
  getBySku(sku: string): Promise<ProductDetail | null>;
  /** Maksimal 8 produk terkait. */
  getRelatedBySku(sku: string): Promise<ProductSummary[]>;
}
