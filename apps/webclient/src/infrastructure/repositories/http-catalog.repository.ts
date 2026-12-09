import type {
  PublicCategoryDto,
  PublicProductDetailDto,
  PublicProductSummaryDto,
} from "@khena/shared";
import type {
  CatalogRepository,
  ProductQuery,
} from "../../application/ports/catalog-repository.port";
import { isAppError } from "../../application/shared/app-error";
import type { HttpClient } from "../http/http-client";

export class HttpCatalogRepository implements CatalogRepository {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  listCategories(query: { page: number; limit: number }) {
    return this.http.getList<PublicCategoryDto>("/categories", query);
  }

  listProducts(query: ProductQuery) {
    return this.http.getList<PublicProductSummaryDto>("/products", query);
  }

  async getProduct(slug: string) {
    try {
      return await this.http.getData<PublicProductDetailDto>(
        `/products/${encodeURIComponent(slug)}`,
      );
    } catch (error) {
      if (isAppError(error) && error.status === 404) return null;
      throw error;
    }
  }
}
