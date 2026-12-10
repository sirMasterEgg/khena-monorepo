import type {
  PublicCollectionDto,
  PublicPageDto,
  PublicProductDetailDto,
  PublicProductSummaryDto,
  PublicRoomTypeDto,
} from "@khena/shared";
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
} from "../../application/ports/storefront-repositories.port";
import { isAppError } from "../../application/shared/app-error";
import { LANDING_FALLBACK } from "../../application/storefront/landing-fallback";
import type { CatalogCategory, CatalogCollection } from "../../domain/entities/catalog";
import type { FeaturedProduct } from "../../domain/entities/featured-product";
import type { LandingContent } from "../../domain/entities/landing-content";
import type { ProductDetail } from "../../domain/entities/product-detail";
import type { ProductSummary } from "../../domain/entities/product-summary";
import type { ServerHttp } from "../http/server-fetch";
import { toLandingContent } from "../mappers/landing-content";
import { toProductDetail } from "../mappers/product-detail";
import { toProductSummary } from "../mappers/product-summary";
import {
  toCatalogCategories,
  toCatalogCollections,
  toCollectionSummaries,
  toFeaturedProduct,
  toPageMeta,
} from "../mappers/storefront";

/** Grid `/shop` 3 kolom: 12 kartu = 4 baris penuh, sama dengan default backend. */
const SHOP_PAGE_LIMIT = 12;
/** Katalog lebih sering berubah daripada konten CMS. */
const CATALOG_REVALIDATE_SECONDS = 60;
const TAXONOMY_REVALIDATE_SECONDS = 300;
/** Paginasi `/categories` per room type, bukan per kategori: ambil sebanyak mungkin sekaligus. */
const TAXONOMY_LIMIT = 50;
/** Dengan 48 per halaman hampir semua koleksi muat di satu halaman; paginasi tetap ada. */
const COLLECTIONS_PAGE_LIMIT = 48;
/** Tidak ada endpoint batch produk: satu request per id, dibatasi jumlahnya. */
const FEATURED_ID_LIMIT = 12;
const FEATURED_RESULT_LIMIT = 3;

export class HttpProductCatalogRepository implements ProductCatalogRepository {
  constructor(private readonly http: ServerHttp) {}

  async list(query: ProductCatalogQuery): Promise<ProductCatalogPage> {
    const result = await this.http.getList<PublicProductSummaryDto>("/products", {
      query: {
        search: query.search,
        category: query.category,
        collection: query.collection,
        sort: query.sort,
        orderDir: query.orderDir,
        page: query.page ?? 1,
        limit: query.limit ?? SHOP_PAGE_LIMIT,
      },
      revalidateSeconds: CATALOG_REVALIDATE_SECONDS,
      tags: ["products"],
    });
    return { items: result.data.map(toProductSummary), meta: toPageMeta(result.meta) };
  }
}

export class HttpCatalogTaxonomyRepository implements CatalogTaxonomyRepository {
  constructor(private readonly http: ServerHttp) {}

  async getCategories(): Promise<CatalogCategory[]> {
    try {
      const result = await this.http.getList<PublicRoomTypeDto>("/categories", {
        query: { page: 1, limit: TAXONOMY_LIMIT },
        revalidateSeconds: TAXONOMY_REVALIDATE_SECONDS,
        tags: ["categories"],
      });
      return toCatalogCategories(result.data);
    } catch (error) {
      console.error("[shop] gagal memuat kategori, chip filter dikosongkan", error);
      return [];
    }
  }

  async getCollections(): Promise<CatalogCollection[]> {
    try {
      const result = await this.http.getList<PublicCollectionDto>("/collections", {
        query: { page: 1, limit: TAXONOMY_LIMIT },
        revalidateSeconds: TAXONOMY_REVALIDATE_SECONDS,
        tags: ["collections"],
      });
      return toCatalogCollections(result.data);
    } catch (error) {
      console.error("[shop] gagal memuat koleksi", error);
      return [];
    }
  }

  async countProductsByCategory(slugs: string[]): Promise<Record<string, number>> {
    // Backend tidak punya endpoint hitung: `meta.total` dari daftar produk dengan limit 1 cukup.
    const entries = await Promise.all(
      slugs.map(async (slug): Promise<[string, number]> => {
        try {
          const result = await this.http.getList<PublicProductSummaryDto>("/products", {
            query: { category: slug, page: 1, limit: 1 },
            revalidateSeconds: CATALOG_REVALIDATE_SECONDS,
            tags: ["products"],
          });
          return [slug, result.meta.total];
        } catch (error) {
          console.error("[categories] gagal menghitung produk kategori", slug, error);
          return [slug, 0];
        }
      }),
    );
    return Object.fromEntries(entries);
  }
}

export class HttpCollectionCatalogRepository implements CollectionCatalogRepository {
  constructor(private readonly http: ServerHttp) {}

  async list(query: CollectionCatalogQuery): Promise<CollectionCatalogPage> {
    const result = await this.http.getList<PublicCollectionDto>("/collections", {
      query: { page: query.page ?? 1, limit: query.limit ?? COLLECTIONS_PAGE_LIMIT },
      // `totalProducts` dan `hasSoldOutProduct` ikut berubah saat stok berubah.
      revalidateSeconds: CATALOG_REVALIDATE_SECONDS,
      tags: ["collections"],
    });
    return { items: toCollectionSummaries(result.data), meta: toPageMeta(result.meta) };
  }
}

export class HttpLandingContentRepository implements LandingContentRepository {
  constructor(private readonly http: ServerHttp) {}

  async get(): Promise<LandingContent> {
    try {
      const result = await this.http.getList<PublicPageDto>("/pages", {
        query: { page: "home" },
        revalidateSeconds: TAXONOMY_REVALIDATE_SECONDS,
        tags: ["pages:home"],
      });
      return toLandingContent(result.data);
    } catch (error) {
      // Konten CMS bukan data kritis: backend mati tidak boleh membuat landing menampilkan error.
      console.error("[landing-content] gagal memuat, memakai fallback", error);
      return LANDING_FALLBACK;
    }
  }
}

export class HttpFeaturedProductRepository implements FeaturedProductRepository {
  constructor(private readonly http: ServerHttp) {}

  async getByIds(ids: string[]): Promise<FeaturedProduct[]> {
    const targetIds = ids.slice(0, FEATURED_ID_LIMIT);
    // allSettled, bukan all: satu produk yang sudah di-unpublish tidak boleh menjatuhkan section.
    // allSettled menjaga urutan editorial dari CMS.
    const results = await Promise.allSettled(
      targetIds.map((id) =>
        this.http.getData<PublicProductDetailDto>(`/products/id/${encodeURIComponent(id)}`, {
          revalidateSeconds: TAXONOMY_REVALIDATE_SECONDS,
          tags: ["products:detail", `products:detail:${id}`],
        }),
      ),
    );
    const products: FeaturedProduct[] = [];
    results.forEach((result, index) => {
      if (result.status === "rejected") {
        console.error(`[featured-product] gagal memuat produk ${targetIds[index]}`, result.reason);
        return;
      }
      products.push(toFeaturedProduct(result.value));
    });
    return products.slice(0, FEATURED_RESULT_LIMIT);
  }
}

/** Harga dan stok berubah lebih sering daripada konten CMS. */
const DETAIL_REVALIDATE_SECONDS = 60;

export class HttpProductDetailRepository implements ProductDetailRepository {
  constructor(private readonly http: ServerHttp) {}

  async getBySku(sku: string): Promise<ProductDetail | null> {
    try {
      const dto = await this.http.getData<PublicProductDetailDto>(
        `/products/${encodeURIComponent(sku)}`,
        {
          revalidateSeconds: DETAIL_REVALIDATE_SECONDS,
          tags: ["products:detail", `products:detail:${sku}`],
        },
      );
      return toProductDetail(dto);
    } catch (error) {
      if (isAppError(error) && error.code === "NOT_FOUND") return null;
      throw error;
    }
  }

  async getRelatedBySku(sku: string): Promise<ProductSummary[]> {
    const rows = await this.http.getData<PublicProductSummaryDto[]>(
      `/products/${encodeURIComponent(sku)}/related`,
      {
        revalidateSeconds: DETAIL_REVALIDATE_SECONDS,
        tags: ["products", `products:related:${sku}`],
      },
    );
    return rows.map(toProductSummary);
  }
}
