import type { CatalogCategory, CatalogCollection } from "../../domain/entities/catalog";
import type { FeaturedProduct } from "../../domain/entities/featured-product";
import type { LandingContent } from "../../domain/entities/landing-content";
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
