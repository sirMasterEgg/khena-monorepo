import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createColor,
  deleteColor,
  listColors,
  updateColor,
} from "../../application/catalog/color.use-cases";
import type { ColorInput, ColorListQuery } from "../../application/ports/color-repository.port";
import { container } from "../../container";

export const colorKeys = {
  all: ["colors"] as const,
  list: (q: ColorListQuery) => ["colors", "list", q] as const,
};

export function useColors(query: ColorListQuery) {
  return useQuery({
    queryKey: colorKeys.list(query),
    queryFn: () => listColors(container.colors, query),
    placeholderData: keepPreviousData,
  });
}

export function useCreateColor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ColorInput) => createColor(container.colors, input),
    meta: { action: "catalog.color.create" },
    onSuccess: () => qc.invalidateQueries({ queryKey: colorKeys.all }),
  });
}

export function useUpdateColor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ColorInput }) =>
      updateColor(container.colors, id, input),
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
