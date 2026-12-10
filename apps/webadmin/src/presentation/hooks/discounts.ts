import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createDiscount,
  type DiscountFormValues,
  deleteDiscount,
  getDiscount,
  getDiscountStats,
  listDiscounts,
  updateDiscount,
} from "../../application/discount/discount.use-cases";
import type { DiscountListQuery } from "../../application/ports/discount-repository.port";
import { container } from "../../container";

export function useDiscounts(query: DiscountListQuery) {
  return useQuery({
    queryKey: ["discounts", "list", query],
    queryFn: () => listDiscounts(container.discounts, query),
    placeholderData: keepPreviousData,
  });
}

export function useDiscountStats() {
  return useQuery({
    queryKey: ["discounts", "stats"],
    queryFn: () => getDiscountStats(container.discounts),
  });
}

export function useDiscount(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["discounts", "detail", id ?? ""],
    queryFn: () => getDiscount(container.discounts, id as string),
    enabled: enabled && Boolean(id),
  });
}

export function useSaveDiscount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id?: string; values: DiscountFormValues }) =>
      id
        ? updateDiscount(container.discounts, id, values)
        : createDiscount(container.discounts, values),
    meta: { action: "discount.discount.save" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["discounts"] }),
  });
}

export function useDeleteDiscount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteDiscount(container.discounts, id),
    meta: { action: "discount.discount.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["discounts"] }),
  });
}
