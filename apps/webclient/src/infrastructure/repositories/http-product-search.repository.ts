import type { PublicProductSummaryDto } from "@khena/shared";
import type { ProductSearchRepository } from "../../application/ports/product-search-repository.port";
import type { ProductSummary } from "../../domain/entities/product-summary";
import type { HttpClient } from "../http/http-client";
import { toProductSummary } from "../mappers/product-summary";

/** Hasil ditampilkan di overlay pencarian, bukan halaman katalog: cukup segenggam. */
const RESULT_LIMIT = 6;

/** Pencarian-saat-mengetik murni interaksi browser, jadi memakai http client browser. */
export class HttpProductSearchRepository implements ProductSearchRepository {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  async search(query: string, signal?: AbortSignal): Promise<ProductSummary[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const result = await this.http.getList<PublicProductSummaryDto>(
      "/products",
      { search: trimmed, limit: RESULT_LIMIT },
      signal,
    );
    return result.data.map(toProductSummary);
  }
}
