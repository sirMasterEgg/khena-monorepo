import type {
  PublicProductDetailDto,
  PublicProductSummaryDto,
  PublicRoomTypeDto,
} from "@khena/shared";
import type {
  CatalogRepository,
  ProductQuery,
} from "../../application/ports/catalog-repository.port";
import { isAppError } from "../../application/shared/app-error";
import type {
  CatalogCategory,
  CatalogProductDetail,
  CatalogProductSummary,
} from "../../domain/catalog/catalog-view";
import type { HttpClient } from "../http/http-client";

/** `GET /categories` kini berisi room type + kategorinya; tampilan memakai daftar kategori datar. */
export function toCategories(roomTypes: PublicRoomTypeDto[]): CatalogCategory[] {
  const seen = new Set<string>();
  const result: CatalogCategory[] = [];
  for (const category of roomTypes.flatMap((room) => room.categories)) {
    if (seen.has(category.id)) continue;
    seen.add(category.id);
    result.push({ id: category.id, name: category.name, slug: category.slug });
  }
  return result;
}

export function toProductSummary(dto: PublicProductSummaryDto): CatalogProductSummary {
  return {
    id: dto.id,
    slug: dto.slug,
    name: dto.name,
    category: dto.category,
    image: dto.image ? { url: dto.image, altText: dto.imageAlt } : null,
    price: dto.priceAfterDiscount,
    compareAtPrice: dto.discountPercent > 0 ? dto.price : null,
    inStock: dto.inStock,
  };
}

export function toProductDetail(dto: PublicProductDetailDto): CatalogProductDetail {
  const image = (url: string) => ({ url, altText: null });
  return {
    id: dto.id,
    slug: dto.slug,
    name: dto.name,
    description: dto.description,
    materials: dto.materialAndCare.materials,
    category: dto.category,
    dimensions: {
      weightGrams: dto.dimensions.product.weight ?? 0,
      depthCm: dto.dimensions.product.depth,
      widthCm: dto.dimensions.product.width,
      heightCm: dto.dimensions.product.height,
    },
    images: dto.media.map(image),
    variants: dto.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      color: variant.color ? { name: variant.color.name, hexCode: variant.color.hexCode } : null,
      price: variant.priceAfterDiscount,
      compareAtPrice: variant.discountPercent > 0 ? variant.price : null,
      stock: variant.stock,
      images: variant.images.map(image),
    })),
  };
}

export class HttpCatalogRepository implements CatalogRepository {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  async listCategories(query: { page: number; limit: number }) {
    const result = await this.http.getList<PublicRoomTypeDto>("/categories", query);
    return { ...result, data: toCategories(result.data) };
  }

  async listProducts(query: ProductQuery) {
    const result = await this.http.getList<PublicProductSummaryDto>("/products", query);
    return { ...result, data: result.data.map(toProductSummary) };
  }

  async getProduct(slug: string) {
    try {
      const dto = await this.http.getData<PublicProductDetailDto>(
        `/products/${encodeURIComponent(slug)}`,
      );
      return toProductDetail(dto);
    } catch (error) {
      if (isAppError(error) && error.status === 404) return null;
      throw error;
    }
  }
}
