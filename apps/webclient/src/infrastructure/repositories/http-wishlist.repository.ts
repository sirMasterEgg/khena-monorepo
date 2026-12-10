import type { AddWishlistRequest, WishlistItemDto } from "@khena/shared";
import type {
  WishlistPage,
  WishlistRepository,
} from "../../application/ports/wishlist-repository.port";
import type { HttpClient } from "../http/http-client";
import { toProductSummary } from "../mappers/product-summary";
import { toPageMeta } from "../mappers/storefront";

/** Limit besar khusus pemindaian SKU (state hati), bukan untuk UI. */
const SKU_SCAN_LIMIT = 100;
/** Jaring pengaman kalau `meta.totalPages` dari server tidak masuk akal. */
const MAX_SCAN_PAGES = 20;

/** Dipanggil dari browser dengan cookie sesi, jadi memakai http client `credentials: include`. */
export class HttpWishlistRepository implements WishlistRepository {
  constructor(private readonly http: HttpClient) {}

  async listPage(page: number, limit: number, signal?: AbortSignal): Promise<WishlistPage> {
    const result = await this.http.getList<WishlistItemDto>("/wishlists", { page, limit }, signal);
    return {
      items: result.data.map((row) => ({ id: row.id, product: toProductSummary(row.product) })),
      meta: toPageMeta(result.meta),
    };
  }

  async listAllSkus(signal?: AbortSignal): Promise<string[]> {
    const skus: string[] = [];
    let page = 1;
    let totalPages = 1;
    do {
      const result = await this.listPage(page, SKU_SCAN_LIMIT, signal);
      for (const item of result.items) skus.push(item.product.sku);
      totalPages = result.meta.totalPages;
      page += 1;
    } while (page <= totalPages && page <= MAX_SCAN_PAGES);
    return skus;
  }

  async add(sku: string): Promise<void> {
    const body: AddWishlistRequest = { sku };
    await this.http.sendData("POST", "/wishlists", body);
  }

  async remove(sku: string): Promise<void> {
    await this.http.sendData("DELETE", `/wishlists/${encodeURIComponent(sku)}`);
  }
}
