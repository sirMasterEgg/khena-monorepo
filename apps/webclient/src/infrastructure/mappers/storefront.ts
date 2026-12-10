import type { PublicCollectionDto, PublicProductDetailDto, PublicRoomTypeDto } from "@khena/shared";
import type { CatalogCategory, CatalogCollection } from "../../domain/entities/catalog";
import type { CollectionSummary } from "../../domain/entities/collection-summary";
import type { FeaturedProduct } from "../../domain/entities/featured-product";
import type { PageMeta } from "../../domain/entities/pagination";

/**
 * Ratakan room type menjadi daftar kategori datar untuk filter bar `/shop`.
 * Satu kategori bisa muncul di dua room type, jadi duplikat dibuang berdasar slug.
 */
export function toCatalogCategories(rooms: PublicRoomTypeDto[]): CatalogCategory[] {
  const seen = new Set<string>();
  const flat: CatalogCategory[] = [];
  for (const room of rooms) {
    for (const category of room.categories) {
      if (seen.has(category.slug)) continue;
      seen.add(category.slug);
      flat.push({ id: category.id, slug: category.slug, name: category.name });
    }
  }
  return flat;
}

export function toCatalogCollections(collections: PublicCollectionDto[]): CatalogCollection[] {
  return collections.map((c) => ({ id: c.id, slug: c.slug, name: c.name }));
}

/** `null` dari API menjadi `undefined` supaya prop opsional React rapi. */
export function toCollectionSummaries(collections: PublicCollectionDto[]): CollectionSummary[] {
  return collections.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    coverImage: c.coverImage ?? undefined,
    heroImage: c.heroImage ?? undefined,
    totalProducts: c.totalProducts,
    hasSoldOutProduct: c.hasSoldOutProduct,
  }));
}

export function toPageMeta(meta: PageMeta): PageMeta {
  return { page: meta.page, limit: meta.limit, total: meta.total, totalPages: meta.totalPages };
}

export function toFeaturedProduct(product: PublicProductDetailDto): FeaturedProduct {
  const firstVariant = product.variants[0];
  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    image: firstVariant?.images[0] ?? product.media[0] ?? undefined,
    soldOut: (firstVariant?.stock ?? 0) <= 0,
  };
}
