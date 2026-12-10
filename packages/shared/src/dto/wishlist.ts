import type { PublicProductSummaryDto } from "./catalog";

/** Satu baris wishlist milik user (`GET /api/wishlists`). `id` adalah id baris wishlist, bukan produk. */
export interface WishlistItemDto {
  id: string;
  product: PublicProductSummaryDto;
}

/** Body `POST /api/wishlists`. `sku` adalah base SKU produk. */
export interface AddWishlistRequest {
  sku: string;
}
