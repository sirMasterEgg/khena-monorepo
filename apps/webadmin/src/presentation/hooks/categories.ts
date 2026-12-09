import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "../../application/catalog/category.use-cases";
import type {
  CategoryInput,
  CategoryListQuery,
} from "../../application/ports/category-repository.port";
import { container } from "../../container";

export const categoryKeys = {
  all: ["categories"] as const,
  list: (q: CategoryListQuery) => ["categories", "list", q] as const,
};

export function useCategories(query: CategoryListQuery) {
  return useQuery({
    queryKey: categoryKeys.list(query),
    queryFn: () => listCategories(container.categories, query),
    placeholderData: keepPreviousData,
  });
}

export function useCreateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CategoryInput) => createCategory(container.categories, input),
    meta: { action: "catalog.category.create" },
    onSuccess: () => qc.invalidateQueries({ queryKey: categoryKeys.all }),
  });
}

export function useUpdateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: CategoryInput }) =>
      updateCategory(container.categories, id, input),
    meta: { action: "catalog.category.update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: categoryKeys.all }),
  });
}

export function useDeleteCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCategory(container.categories, id),
    meta: { action: "catalog.category.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: categoryKeys.all }),
  });
}
