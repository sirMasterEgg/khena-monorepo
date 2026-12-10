import type { ListEnvelope } from "@khena/shared";
import type {
  CatalogCategory,
  CatalogProductDetail,
  CatalogProductSummary,
} from "../../domain/catalog/catalog-view";

export interface ProductQuery {
  search?: string;
  category?: string;
  sort?: "newest" | "price_asc" | "price_desc" | "name";
  page: number;
  limit: number;
}

export interface CatalogRepository {
  listCategories(query: { page: number; limit: number }): Promise<ListEnvelope<CatalogCategory>>;
  listProducts(query: ProductQuery): Promise<ListEnvelope<CatalogProductSummary>>;
  /** 404 → null. */
  getProduct(slug: string): Promise<CatalogProductDetail | null>;
}
