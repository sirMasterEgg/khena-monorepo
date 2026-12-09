import type { CategoryStatus } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Category, CategoryWithCount } from "./category";

export interface CategoryListQuery extends PageQuery {
  search?: string;
  status?: CategoryStatus;
}

export interface NewCategory {
  id: string;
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
}
