import type { CategoryStatus } from "@khena/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  countCategoriesByRoomType,
  createCategory,
  deleteCategories,
  deleteCategory,
  getCategory,
  getCategoryStats,
  listCategories,
  setCategoriesStatus,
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
  stats: ["categories", "stats"] as const,
  detail: (id: string) => ["categories", "detail", id] as const,
};

export function useCategories(query: CategoryListQuery, enabled = true) {
  return useQuery({
    queryKey: categoryKeys.list(query),
    queryFn: () => listCategories(container.categories, query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Kartu statistik selalu angka keseluruhan, bukan hitungan halaman aktif. */
export function useCategoryStats() {
  return useQuery({
    queryKey: categoryKeys.stats,
    queryFn: () => getCategoryStats(container.categories),
  });
}

export function useCategory(id: string | undefined) {
  return useQuery({
    queryKey: categoryKeys.detail(id ?? ""),
    queryFn: () => getCategory(container.categories, id as string),
    enabled: Boolean(id),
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

export function useBulkDeleteCategories() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => deleteCategories(container.categories, ids),
    meta: { action: "catalog.category.bulk_delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: categoryKeys.all }),
  });
}

export function useBulkCategoryStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, status }: { ids: string[]; status: CategoryStatus }) =>
      setCategoriesStatus(container.categories, ids, status),
    meta: { action: "catalog.category.bulk_update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: categoryKeys.all }),
  });
}

/** Dipicu aksi user (bukan render), jadi mutation: berapa category yang masih memakai room type. */
export function useCountCategoriesByRoomType() {
  return useMutation({
    mutationFn: (roomTypeId: string) => countCategoriesByRoomType(container.categories, roomTypeId),
    meta: { action: "catalog.room_type.check_usage" },
  });
}
