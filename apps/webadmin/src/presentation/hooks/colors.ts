import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type ColorFormValues,
  createColor,
  createFinish,
  deleteColor,
  deleteFinish,
  listColors,
  listFinishesWithColors,
  updateColor,
} from "../../application/catalog/color.use-cases";
import type { ColorListQuery } from "../../application/ports/color-repository.port";
import { container } from "../../container";

export const colorKeys = {
  all: ["colors"] as const,
  list: (q: ColorListQuery) => ["colors", "list", q] as const,
  finishes: ["colors", "finishes"] as const,
};

/** Daftar datar (dipakai pemilih warna di form produk). */
export function useColors(query: ColorListQuery) {
  return useQuery({
    queryKey: colorKeys.list(query),
    queryFn: () => listColors(container.colors, query),
    placeholderData: keepPreviousData,
  });
}

/** Isi halaman Color: finish beserta color-nya. */
export function useFinishesWithColors() {
  return useQuery({
    queryKey: colorKeys.finishes,
    queryFn: () => listFinishesWithColors(container.finishes, container.colors),
  });
}

export function useCreateColor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: ColorFormValues) => createColor(container.colors, values),
    meta: { action: "catalog.color.create" },
    onSuccess: () => qc.invalidateQueries({ queryKey: colorKeys.all }),
  });
}

export function useUpdateColor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: ColorFormValues }) =>
      updateColor(container.colors, id, values),
    meta: { action: "catalog.color.update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: colorKeys.all }),
  });
}

export function useDeleteColor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteColor(container.colors, id),
    meta: { action: "catalog.color.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: colorKeys.all }),
  });
}

export function useCreateFinish() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => createFinish(container.finishes, name),
    meta: { action: "catalog.finish.create" },
    onSuccess: () => qc.invalidateQueries({ queryKey: colorKeys.all }),
  });
}

export function useDeleteFinish() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteFinish(container.finishes, id),
    meta: { action: "catalog.finish.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: colorKeys.all }),
  });
}
