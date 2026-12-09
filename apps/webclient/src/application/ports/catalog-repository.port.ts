import type {
  ListEnvelope,
  PublicCategoryDto,
  PublicProductDetailDto,
  PublicProductSummaryDto,
} from "@khena/shared";

export interface ProductQuery {
  search?: string;
  category?: string;
  sort?: "newest" | "price_asc" | "price_desc" | "name";
  page: number;
  limit: number;
}

export interface CatalogRepository {
  listCategories(query: { page: number; limit: number }): Promise<ListEnvelope<PublicCategoryDto>>;
  listProducts(query: ProductQuery): Promise<ListEnvelope<PublicProductSummaryDto>>;
  /** 404 → null. */
  getProduct(slug: string): Promise<PublicProductDetailDto | null>;
}
