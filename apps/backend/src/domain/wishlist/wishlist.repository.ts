import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";

/** Satu produk yang disimpan user. `id` adalah id baris wishlist, bukan id produk. */
export interface WishlistEntry {
  id: string;
  productId: string;
  createdAt: Date;
}

export interface NewWishlistEntry {
  id: string;
  userId: string;
  productId: string;
}

export interface WishlistRepository {
  /**
   * Menyimpan bila produk belum ada di wishlist user. `false` bila sudah ada: idempoten dan
   * tahan balapan (tidak melempar error unik).
   */
  addIfAbsent(data: NewWishlistEntry, actor: Actor): Promise<boolean>;
  /** Terbaru dulu. */
  listByUser(userId: string, query: PageQuery): Promise<Paginated<WishlistEntry>>;
  /** `false` bila produk tidak ada di wishlist user. */
  softDelete(userId: string, productId: string, actor: Actor): Promise<boolean>;
}
