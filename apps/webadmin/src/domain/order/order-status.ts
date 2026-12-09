import type { OrderStatus, PaymentStatus } from "@khena/shared";

/** Salinan aturan backend (docs/instruksi/06 §2.2) supaya UI hanya menawarkan transisi yang sah. */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

/** Status tujuan yang boleh dipilih: order belum dibayar hanya boleh dibatalkan. */
export function allowedNextStatuses(order: {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
}): OrderStatus[] {
  return ORDER_TRANSITIONS[order.status].filter(
    (to) => order.paymentStatus === "paid" || to === "cancelled",
  );
}
