import type {
  CategoryInput,
  CategoryListQuery,
  CategoryRepository,
} from "../ports/category-repository.port";

// Use case frontend berupa fungsi tipis (00 §3.3). Nama aksi untuk log ada di meta.action mutation.

export function listCategories(repo: CategoryRepository, query: CategoryListQuery) {
  return repo.list({ ...query, search: query.search?.trim() || undefined });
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
