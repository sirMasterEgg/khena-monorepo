import type { CollectionStatus } from "@khena/shared";
import type { AuditInfo } from "../shared/audit";

export interface Collection extends AuditInfo {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  coverMediaId: string | null;
  bannerMediaId: string | null;
  status: CollectionStatus;
}

export interface CollectionListItem extends Collection {
  /** Item aktif dengan varian + produk yang belum di-soft delete. */
  totalProducts: number;
}

/** Satu varian di collection. Lama: products[] ({id, name, sku, order}). */
export interface CollectionItem {
  variantId: string;
  sku: string;
  productName: string;
  sortOrder: number;
}

export interface CollectionStats {
  totalCollections: number;
  published: number;
  draft: number;
  totalProductsInCollections: number;
}
