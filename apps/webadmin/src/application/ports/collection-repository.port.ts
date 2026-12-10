import type {
  CollectionDetailDto,
  CollectionDto,
  CollectionStatsDto,
  CollectionStatus,
  ListEnvelope,
} from "@khena/shared";

export type CollectionSortField = "name" | "slug" | "createdAt";

export interface CollectionListQuery {
  page: number;
  limit: number;
  search?: string;
  status?: CollectionStatus;
  sort?: CollectionSortField;
  order?: "asc" | "desc";
}

/** Body POST/PATCH. `variantIds` berurutan sesuai urutan tampil; PATCH menggantikan seluruh daftar. */
export interface CollectionBody {
  name: string;
  slug: string;
  status: CollectionStatus;
  coverMediaId: string | null;
  bannerMediaId: string | null;
  variantIds: string[];
}

export interface CollectionRepository {
  list(query: CollectionListQuery): Promise<ListEnvelope<CollectionDto>>;
  stats(): Promise<CollectionStatsDto>;
  get(id: string): Promise<CollectionDetailDto>;
  create(body: CollectionBody): Promise<CollectionDetailDto>;
  update(id: string, body: Partial<CollectionBody>): Promise<CollectionDetailDto>;
  remove(id: string): Promise<void>;
}
