import type { CategoryDto, CategoryStatus, ListEnvelope } from "@khena/shared";

export interface CategoryListQuery {
  page: number;
  limit: number;
  search?: string;
  status?: CategoryStatus;
}

export interface CategoryInput {
  name: string;
  slug?: string;
  status: CategoryStatus;
  sortOrder?: number;
}

export interface CategoryRepository {
  list(query: CategoryListQuery): Promise<ListEnvelope<CategoryDto>>;
  get(id: string): Promise<CategoryDto>;
  create(input: CategoryInput): Promise<CategoryDto>;
  update(id: string, input: Partial<CategoryInput>): Promise<CategoryDto>;
  remove(id: string): Promise<void>;
}
