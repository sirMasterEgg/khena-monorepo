import type { ProductSummary } from "../../domain/entities/product-summary";

export interface ProductSearchRepository {
  /** `signal` membatalkan request usang saat user mengetik lebih cepat dari jawaban server. */
  search(query: string, signal?: AbortSignal): Promise<ProductSummary[]>;
}
