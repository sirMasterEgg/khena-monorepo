import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getOrder, listOrders, updateOrderStatus } from "../../application/order/order.use-cases";
import type {
  OrderListQuery,
  UpdateOrderStatusInput,
} from "../../application/ports/order-repository.port";
import { container } from "../../container";
import { productKeys } from "./products";

export const orderKeys = {
  all: ["orders"] as const,
  list: (q: OrderListQuery) => ["orders", "list", q] as const,
  detail: (id: string) => ["orders", "detail", id] as const,
};

export function useOrders(query: OrderListQuery) {
  return useQuery({
    queryKey: orderKeys.list(query),
    queryFn: () => listOrders(container.orders, query),
    placeholderData: keepPreviousData,
  });
}

export function useOrder(id: string) {
  return useQuery({
    queryKey: orderKeys.detail(id),
    queryFn: () => getOrder(container.orders, id),
  });
}

export function useUpdateOrderStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateOrderStatusInput }) =>
      updateOrderStatus(container.orders, id, input),
    meta: { action: "order.admin.update_status" },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: orderKeys.all });
      // Membatalkan order mengembalikan stok varian.
      qc.invalidateQueries({ queryKey: productKeys.all });
    },
  });
}
