import type {
  CheckoutItemInput,
  CreateManualOrderRequest,
  MarkOrderPackedRequest,
  OrderStatusFilter,
  UpdateOrderDetailsRequest,
} from "@khena/shared";
import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  createManualOrder,
  exportOrdersCsv,
  getOrder,
  getOrderInvoices,
  getOrderShippingLabels,
  getOrderStats,
  getShippingCost,
  listOrders,
  markOrderPacked,
  searchOrderVariants,
  updateOrderDetails,
  updateOrderStatus,
} from "../../application/order/order.use-cases";
import type {
  OrderListQuery,
  UpdateOrderStatusInput,
} from "../../application/ports/order-repository.port";
import { container } from "../../container";
import { useSession } from "../stores/session.store";
import { productKeys } from "./products";

export const orderKeys = {
  all: ["orders"] as const,
  list: (q: OrderListQuery) => ["orders", "list", q] as const,
  stats: ["orders", "stats"] as const,
  detail: (id: string) => ["orders", "detail", id] as const,
  variants: (search: string) => ["order-variants", search] as const,
};

export function useOrders(query: OrderListQuery) {
  return useQuery({
    queryKey: orderKeys.list(query),
    queryFn: () => listOrders(container.orders, query),
    placeholderData: keepPreviousData,
  });
}

export function useOrderStats() {
  return useQuery({
    queryKey: orderKeys.stats,
    queryFn: () => getOrderStats(container.orders),
  });
}

export function useOrder(id: string) {
  return useQuery({
    queryKey: orderKeys.detail(id),
    queryFn: () => getOrder(container.orders, id),
    enabled: Boolean(id),
  });
}

/** Stok varian ikut berubah saat order dibatalkan/dibuat, jadi cache produk & stok di-refresh juga. */
function invalidateAfterOrderChange(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: orderKeys.all });
  qc.invalidateQueries({ queryKey: ["order-variants"] });
  qc.invalidateQueries({ queryKey: productKeys.all });
  qc.invalidateQueries({ queryKey: ["stocks"] });
}

export function useUpdateOrderStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateOrderStatusInput }) =>
      updateOrderStatus(container.orders, id, input),
    meta: { action: "order.order.update_status" },
    onSuccess: (updated, { id }) => {
      qc.setQueryData(orderKeys.detail(id), updated);
      invalidateAfterOrderChange(qc);
    },
  });
}

export function useUpdateOrderDetails() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateOrderDetailsRequest }) =>
      updateOrderDetails(container.orders, id, body),
    meta: { action: "order.order.update_details" },
    onSuccess: (updated, { id }) => {
      qc.setQueryData(orderKeys.detail(id), updated);
      qc.invalidateQueries({ queryKey: ["orders", "list"] });
    },
  });
}

export function useMarkOrderPacked() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: MarkOrderPackedRequest }) =>
      markOrderPacked(container.orders, id, body),
    meta: { action: "order.order.mark_packed" },
    onSuccess: (updated, { id }) => qc.setQueryData(orderKeys.detail(id), updated),
  });
}

export function useExportOrders() {
  return useMutation({
    mutationFn: (ids: string[]) => exportOrdersCsv(container.orders, ids),
    meta: { action: "order.order.export_csv" },
  });
}

export function useOrderInvoices(ids: string[], enabled: boolean) {
  return useQuery({
    queryKey: ["orders", "documents", "invoice", ids],
    queryFn: () => getOrderInvoices(container.orders, ids),
    enabled: enabled && ids.length > 0,
  });
}

export function useOrderShippingLabels(ids: string[], enabled: boolean) {
  return useQuery({
    queryKey: ["orders", "documents", "label", ids],
    queryFn: () => getOrderShippingLabels(container.orders, ids),
    enabled: enabled && ids.length > 0,
  });
}

/** Estimasi ongkir order sales: hanya jalan bila kode pos dan item ada. */
export function useShippingCost(postalCode: string, items: CheckoutItemInput[], enabled: boolean) {
  return useQuery({
    queryKey: ["orders", "shipping-cost", postalCode, items],
    queryFn: () => getShippingCost(container.orders, postalCode, items),
    enabled,
    // Kegagalan penyedia ongkir biasanya bukan error sementara.
    retry: false,
  });
}

export function useOrderVariants(search: string) {
  return useQuery({
    queryKey: orderKeys.variants(search),
    queryFn: () => searchOrderVariants(container.orders, search),
    placeholderData: keepPreviousData,
  });
}

export function useCreateManualOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateManualOrderRequest) => createManualOrder(container.orders, body),
    meta: { action: "order.order.create_manual" },
    onSuccess: () => invalidateAfterOrderChange(qc),
  });
}

/** Dipakai tab "Awaiting fulfilment" dan badge menu Orders supaya angkanya selalu sama. */
export const AWAITING_FULFILLMENT_STATUS = "awaiting_fulfillment" satisfies OrderStatusFilter;

/** Jumlah order menunggu diproses untuk badge menu Orders. 0 bila tanpa `order.read`. */
export function usePendingOrderCount(): number {
  const me = useSession((state) => state.me);
  const allowed = me?.permissions.includes("order.read") ?? false;
  const query = useQuery({
    queryKey: [...orderKeys.all, "pending-count"],
    queryFn: async () =>
      (
        await listOrders(container.orders, {
          status: AWAITING_FULFILLMENT_STATUS,
          page: 1,
          limit: 1,
        })
      ).meta.total,
    enabled: allowed,
  });
  return allowed ? (query.data ?? 0) : 0;
}
