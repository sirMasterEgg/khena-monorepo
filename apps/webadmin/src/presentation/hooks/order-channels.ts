import type { LogMarketplaceOrderRequest } from "@khena/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createPosOrder,
  deleteMarketplaceOrder,
  downloadMarketplaceTemplate,
  getDeliveryStats,
  getDeliveryWeek,
  getMarketplaceStats,
  getOverdueDeliveries,
  importMarketplaceCsv,
  listMarketplaceOrders,
  logMarketplaceOrder,
  type PosCheckoutInput,
  searchMarketplaceVariants,
  searchPosVariants,
} from "../../application/order-channel/order-channel.use-cases";
import type { MarketplaceOrderListQuery } from "../../application/ports/order-channel-repository.port";
import { container } from "../../container";
import { productKeys } from "./products";

// ----- POS -----

export function usePosVariants(search: string) {
  return useQuery({
    queryKey: ["pos-variants", search],
    queryFn: () => searchPosVariants(container.pos, search),
    placeholderData: keepPreviousData,
  });
}

export function useMarketplaceVariants(search: string) {
  return useQuery({
    queryKey: ["marketplace", "variants", search],
    queryFn: () => searchMarketplaceVariants(container.marketplace, search),
    placeholderData: keepPreviousData,
  });
}

export function useCreatePosOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PosCheckoutInput) => createPosOrder(container.pos, input),
    meta: { action: "pos.create" },
    onSuccess: () => {
      // Stok varian berubah di server; statistik customer dan daftar order ikut berubah.
      qc.invalidateQueries({ queryKey: ["pos-variants"] });
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["stocks"] });
      qc.invalidateQueries({ queryKey: productKeys.all });
    },
    onError: () => qc.invalidateQueries({ queryKey: ["pos-variants"] }),
  });
}

// ----- Deliveries -----

export function useDeliveryStats() {
  return useQuery({
    queryKey: ["deliveries", "stats"],
    queryFn: () => getDeliveryStats(container.deliveries),
  });
}

export function useDeliveryWeek(weekStart: string) {
  return useQuery({
    queryKey: ["deliveries", "week", weekStart],
    queryFn: () => getDeliveryWeek(container.deliveries, weekStart),
    placeholderData: keepPreviousData,
  });
}

export function useOverdueDeliveries() {
  return useQuery({
    queryKey: ["deliveries", "overdue"],
    queryFn: () => getOverdueDeliveries(container.deliveries),
  });
}

// ----- Marketplace -----

export function useMarketplaceStats() {
  return useQuery({
    queryKey: ["marketplace", "stats"],
    queryFn: () => getMarketplaceStats(container.marketplace),
  });
}

export function useMarketplaceOrders(query: MarketplaceOrderListQuery) {
  return useQuery({
    queryKey: ["marketplace", "orders", query],
    queryFn: () => listMarketplaceOrders(container.marketplace, query),
    placeholderData: keepPreviousData,
  });
}

/** Mencatat/membatalkan order marketplace mengubah stok dan daftar order. */
function useInvalidateMarketplace() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["marketplace"] });
    qc.invalidateQueries({ queryKey: ["orders"] });
    qc.invalidateQueries({ queryKey: ["stocks"] });
    qc.invalidateQueries({ queryKey: productKeys.all });
  };
}

export function useLogMarketplaceOrder() {
  const invalidate = useInvalidateMarketplace();
  return useMutation({
    mutationFn: (body: LogMarketplaceOrderRequest) =>
      logMarketplaceOrder(container.marketplace, body),
    meta: { action: "marketplace.log" },
    onSuccess: invalidate,
  });
}

export function useDeleteMarketplaceOrder() {
  const invalidate = useInvalidateMarketplace();
  return useMutation({
    mutationFn: (id: string) => deleteMarketplaceOrder(container.marketplace, id),
    meta: { action: "marketplace.delete" },
    onSuccess: invalidate,
  });
}

export function useImportMarketplaceCsv() {
  const invalidate = useInvalidateMarketplace();
  return useMutation({
    mutationFn: (file: File) => importMarketplaceCsv(container.marketplace, file),
    meta: { action: "marketplace.import" },
    onSuccess: invalidate,
  });
}

export function useDownloadMarketplaceTemplate() {
  return useMutation({
    mutationFn: () => downloadMarketplaceTemplate(container.marketplace),
    meta: { action: "marketplace.template" },
  });
}
