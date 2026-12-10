import type { PageMeta } from "../../domain/entities/pagination";
import type { WishlistItem } from "../../domain/entities/wishlist-item";

export interface WishlistPage {
  items: WishlistItem[];
  meta: PageMeta;
}

/** Wishlist user. Semua method butuh sesi login; tanpa sesi backend membalas 401. */
export interface WishlistRepository {
  /** Satu halaman wishlist untuk UI "Saved Pieces". */
  listPage(page: number, limit: number, signal?: AbortSignal): Promise<WishlistPage>;
  /** Seluruh SKU tersimpan, untuk menentukan state hati di kartu produk. */
  listAllSkus(signal?: AbortSignal): Promise<string[]>;
  /** Idempoten di backend: menambah SKU yang sudah ada bukan error. */
  add(sku: string): Promise<void>;
  remove(sku: string): Promise<void>;
}
