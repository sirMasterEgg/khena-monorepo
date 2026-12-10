import type { CategoryDto, CategoryStatsDto, CategoryStatus, ListEnvelope } from "@khena/shared";

/** Kolom sort yang dikenal API (nama UI lama dipetakan di use case). */
export type CategorySortField = "name" | "displayOrder" | "roomType" | "createdAt";

export interface CategoryListQuery {
  page: number;
  limit: number;
  search?: string;
  status?: CategoryStatus;
  roomTypeId?: string;
  sort?: CategorySortField;
  /** Arah sort. */
  order?: "asc" | "desc";
}

export interface CategoryInput {
  roomTypeId: string;
  name: string;
  slug?: string;
  status: CategoryStatus;
  sortOrder?: number;
}

export interface CategoryRepository {
  list(query: CategoryListQuery): Promise<ListEnvelope<CategoryDto>>;
  stats(): Promise<CategoryStatsDto>;
  get(id: string): Promise<CategoryDto>;
  create(input: CategoryInput): Promise<CategoryDto>;
  update(id: string, input: Partial<CategoryInput>): Promise<CategoryDto>;
  remove(id: string): Promise<void>;
}
