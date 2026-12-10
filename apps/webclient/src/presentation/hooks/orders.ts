"use client";

import { useQuery } from "@tanstack/react-query";
import { listMyOrders, loadOrder } from "@/application/order/order.use-cases";
import { containerClient } from "@/container.client";

/** Detail order (me atau bookmark). `refetchUnpaid`: ulangi tiap 5 detik maksimal 12 kali selagi unpaid. */
export function useOrder(
  invoiceNumber: string,
  options: { refetchUnpaid?: boolean; token?: string } = {},
) {
  const { user, isPending } = containerClient.auth.useSession();
  return useQuery({
    queryKey: ["order", invoiceNumber, user?.id ?? null, options.token ?? null],
    queryFn: () => loadOrder(containerClient, invoiceNumber, Boolean(user), options.token),
    enabled: !isPending,
    refetchInterval: (query) =>
      options.refetchUnpaid &&
      query.state.data?.paymentStatus === "unpaid" &&
      query.state.dataUpdateCount < 12
        ? 5000
        : false,
  });
}

export function useMyOrders(page: number, enabled: boolean) {
  return useQuery({
    queryKey: ["my-orders", page],
    queryFn: () => listMyOrders(containerClient.orders, { page, limit: 10 }),
    enabled,
  });
}
