import type { OrderStatus, PaymentStatus } from "@khena/shared";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Pending",
  processing: "Processing",
  shipped: "Shipped",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  unpaid: "Awaiting payment",
  paid: "Paid",
  expired: "Expired",
  failed: "Failed",
};

/** Teks utama hasil pembayaran di halaman /checkout/finish. */
export function paymentHeadline(paymentStatus: PaymentStatus): string {
  if (paymentStatus === "paid") return "Payment successful";
  if (paymentStatus === "unpaid") return "Awaiting payment";
  return "Payment was not successful, the order was cancelled";
}
