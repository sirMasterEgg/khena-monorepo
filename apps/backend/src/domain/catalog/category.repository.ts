import type { CategoryStatus } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Category, CategoryStats, CategoryWithCount } from "./category";

export const CATEGORY_SORT_FIELDS = ["name", "displayOrder", "roomType", "createdAt"] as const;
export type CategorySortField = (typeof CATEGORY_SORT_FIELDS)[number];

export interface CategoryListQuery extends PageQuery {
  search?: string;
  status?: CategoryStatus;
  roomTypeId?: string;
  /** Default displayOrder (sortOrder lalu nama). */
  sort?: CategorySortField;
  order?: "asc" | "desc";
}

export interface NewCategory {
  id: string;
  roomTypeId: string;
  name: string;
  slug: string;
  status: CategoryStatus;
  sortOrder: number;
}

/** Semua query baca hanya mengembalikan baris yang belum di-soft delete. */
export interface CategoryRepository {
  findById(id: string): Promise<CategoryWithCount | null>;
  findBySlug(slug: string): Promise<Category | null>;
  list(query: CategoryListQuery): Promise<Paginated<CategoryWithCount>>;
  /** Untuk storefront: hanya `published`, urut sortOrder lalu nama. */
  listPublished(query: PageQuery): Promise<Paginated<Category>>;
  create(data: NewCategory, actor: Actor): Promise<Category>;
  update(id: string, patch: Partial<Omit<NewCategory, "id">>, actor: Actor): Promise<Category>;
  softDelete(id: string, actor: Actor): Promise<void>;
  countActiveProducts(id: string): Promise<number>;
  stats(): Promise<CategoryStats>;
}
