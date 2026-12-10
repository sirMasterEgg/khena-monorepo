import type { ProductSummary } from "./product-summary";

/**
 * Satu baris wishlist milik user. `id` adalah id baris wishlist (bukan id produk);
 * yang dipakai untuk menambah/menghapus adalah `product.sku` (base SKU).
 */
export interface WishlistItem {
  id: string;
  product: ProductSummary;
}
