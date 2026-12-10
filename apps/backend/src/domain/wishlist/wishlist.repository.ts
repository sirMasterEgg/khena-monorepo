import type { Actor } from "../shared/actor";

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
  /**
   * Semua isi wishlist user, terbaru dulu, tanpa paginasi. Paginasi dilakukan use case setelah
   * produk yang tidak layak tayang dibuang, supaya `total` dan isi halaman konsisten.
   */
  listAllByUser(userId: string): Promise<WishlistEntry[]>;
  /** `false` bila produk tidak ada di wishlist user. */
  softDelete(userId: string, productId: string, actor: Actor): Promise<boolean>;
}
