import type { CollectionStatus } from "../enums";
import type { AuditDto } from "./access";
import type { MediaFileDto } from "./media";

/** Lama: Collection + totalProducts (GET /collections). Cover/banner = media lengkap. */
export interface CollectionDto extends AuditDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  coverImage: MediaFileDto | null;
  bannerImage: MediaFileDto | null;
  status: CollectionStatus;
  totalProducts: number;
}

/** Item di detail collection. Lama: products[] ({ id, name, sku, order }); `id` = id varian. */
export interface CollectionItemDto {
  variantId: string;
  sku: string;
  productName: string;
  sortOrder: number;
}

export interface CollectionDetailDto extends CollectionDto {
  items: CollectionItemDto[];
}

/** Lama: CollectionStats. */
export interface CollectionStatsDto {
  totalCollections: number;
  published: number;
  draft: number;
  totalProductsInCollections: number;
}
