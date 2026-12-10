import type { CatalogCategory, CatalogCollection } from "../../domain/entities/catalog";
import type { FeaturedProduct } from "../../domain/entities/featured-product";
import type { LandingContent } from "../../domain/entities/landing-content";
import type { ProductDetail } from "../../domain/entities/product-detail";
import type { ProductSummary } from "../../domain/entities/product-summary";
import type {
  CatalogTaxonomyRepository,
  CollectionCatalogPage,
  CollectionCatalogQuery,
  CollectionCatalogRepository,
  FeaturedProductRepository,
  LandingContentRepository,
  ProductCatalogPage,
  ProductCatalogQuery,
  ProductCatalogRepository,
  ProductDetailRepository,
} from "../ports/storefront-repositories.port";

/**
 * Sengaja melempar: yang menangkap kegagalan adalah halaman, supaya bisa membedakan
 * "katalog tidak tersedia" dari "filter tidak menghasilkan apa-apa".
 */
export function getCatalogProducts(
  repo: ProductCatalogRepository,
  query: ProductCatalogQuery,
): Promise<ProductCatalogPage> {
  return repo.list(query);
}

export interface ShopFilters {
  categories: CatalogCategory[];
  collections: CatalogCollection[];
}

/** Tidak pernah melempar: filter bar kosong lebih baik daripada `/shop` mati. */
export async function getShopFilters(repo: CatalogTaxonomyRepository): Promise<ShopFilters> {
  const [categories, collections] = await Promise.all([
    repo.getCategories(),
    repo.getCollections(),
  ]);
  return { categories, collections };
}

export interface CategoryWithCount {
  category: CatalogCategory;
  pieceCount: number;
}

export async function getCategoriesWithCounts(
  repo: CatalogTaxonomyRepository,
): Promise<CategoryWithCount[]> {
  const categories = await repo.getCategories();
  const counts = await repo.countProductsByCategory(categories.map((c) => c.slug));
  return categories.map((category) => ({ category, pieceCount: counts[category.slug] ?? 0 }));
}

export function getCollectionCatalog(
  repo: CollectionCatalogRepository,
  query: CollectionCatalogQuery = {},
): Promise<CollectionCatalogPage> {
  return repo.list(query);
}

export function getLandingContent(repo: LandingContentRepository): Promise<LandingContent> {
  return repo.get();
}

export async function getFeaturedProducts(
  repo: FeaturedProductRepository,
  ids: string[],
): Promise<FeaturedProduct[]> {
  if (ids.length === 0) return [];
  return repo.getByIds(ids);
}

/**
 * Detail produk untuk PDP. `null` hanya untuk produk yang tidak ada atau tidak tayang; error lain
 * dilempar supaya jatuh ke error boundary, bukan menyamar jadi 404.
 */
export function getProductDetail(
  repo: ProductDetailRepository,
  sku: string,
): Promise<ProductDetail | null> {
  return repo.getBySku(sku);
}

/** Related Pieces bukan konten kritis: gagal memuat cukup menyembunyikan section. */
export async function getRelatedProductSummaries(
  repo: ProductDetailRepository,
  sku: string,
): Promise<ProductSummary[]> {
  try {
    return await repo.getRelatedBySku(sku);
  } catch (error) {
    console.error(`[product-detail] gagal memuat related untuk ${sku}`, error);
    return [];
  }
}
