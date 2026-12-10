import type { CollectionStatus } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Collection, CollectionItem, CollectionListItem, CollectionStats } from "./collection";

export const COLLECTION_SORT_FIELDS = ["name", "slug", "createdAt"] as const;
export type CollectionSortField = (typeof COLLECTION_SORT_FIELDS)[number];

export interface CollectionListQuery extends PageQuery {
  search?: string;
  status?: CollectionStatus;
  /** Default createdAt. */
  sort?: CollectionSortField;
  /** Default desc. */
  order?: "asc" | "desc";
}

export interface NewCollection {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  coverMediaId: string | null;
  bannerMediaId: string | null;
  status: CollectionStatus;
}

export interface CollectionRepository {
  findById(id: string): Promise<Collection | null>;
  findBySlug(slug: string): Promise<Collection | null>;
  list(query: CollectionListQuery): Promise<Paginated<CollectionListItem>>;
  create(data: NewCollection, actor: Actor): Promise<Collection>;
  update(id: string, patch: Partial<Omit<NewCollection, "id">>, actor: Actor): Promise<Collection>;
  softDelete(id: string, actor: Actor): Promise<void>;
  /** Item aktif terurut sortOrder; varian/produk yang di-soft delete tidak ikut. */
  listItems(collectionId: string): Promise<CollectionItem[]>;
  /**
   * Mengganti isi collection: id yang tidak ada di daftar di-soft delete, yang baru di-insert,
   * yang tetap diperbarui urutannya (indeks array = sortOrder).
   */
  replaceItems(
    collectionId: string,
    variantIds: string[],
    newItemId: () => string,
    actor: Actor,
  ): Promise<void>;
  /** Subset `ids` yang masih berupa varian aktif (varian dan produknya belum di-soft delete). */
  findActiveVariantIds(ids: string[]): Promise<string[]>;
  stats(): Promise<CollectionStats>;
}
