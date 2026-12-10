import type { CategoryStatus } from "@khena/shared";
import type {
  CategoryInput,
  CategoryListQuery,
  CategoryRepository,
  CategorySortField,
} from "../ports/category-repository.port";

// Use case frontend berupa fungsi tipis (00 §3.3). Nama aksi untuk log ada di meta.action mutation.

/** Opsi sort di UI lama (Newest, Oldest, Name A-Z, Display order) → kolom + arah di API. */
export type CategorySortOption = "newest" | "oldest" | "name-az" | "order";

export function mapCategorySort(option: string): {
  sort: CategorySortField;
  order: "asc" | "desc";
} {
  switch (option) {
    case "name-az":
      return { sort: "name", order: "asc" };
    case "order":
      return { sort: "displayOrder", order: "asc" };
    case "oldest":
      return { sort: "createdAt", order: "asc" };
    default:
      return { sort: "createdAt", order: "desc" };
  }
}

export function listCategories(repo: CategoryRepository, query: CategoryListQuery) {
  return repo.list({ ...query, search: query.search?.trim() || undefined });
}

export function getCategoryStats(repo: CategoryRepository) {
  return repo.stats();
}

export function getCategory(repo: CategoryRepository, id: string) {
  return repo.get(id);
}

function normalize(input: CategoryInput): CategoryInput {
  return { ...input, name: input.name.trim(), slug: input.slug?.trim() || undefined };
}

export function createCategory(repo: CategoryRepository, input: CategoryInput) {
  return repo.create(normalize(input));
}

export function updateCategory(repo: CategoryRepository, id: string, input: CategoryInput) {
  return repo.update(id, normalize(input));
}

export function deleteCategory(repo: CategoryRepository, id: string) {
  return repo.remove(id);
}

/** Operasi massal: tidak ada endpoint bulk, jadi satu per satu dan sebagian boleh gagal. */
export function deleteCategories(repo: CategoryRepository, ids: string[]) {
  return Promise.allSettled(ids.map((id) => repo.remove(id)));
}

export function setCategoriesStatus(
  repo: CategoryRepository,
  ids: string[],
  status: CategoryStatus,
) {
  return Promise.allSettled(ids.map((id) => repo.update(id, { status })));
}

/** Jumlah category yang memakai room type (guard UI sebelum menghapus room type). */
export async function countCategoriesByRoomType(repo: CategoryRepository, roomTypeId: string) {
  // limit 1: yang dibutuhkan hanya meta.total.
  return (await repo.list({ page: 1, limit: 1, roomTypeId })).meta.total;
}
