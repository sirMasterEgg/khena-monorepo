import type { OrderStatus, PaymentStatus } from "@khena/shared";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Menunggu",
  processing: "Diproses",
  shipped: "Dikirim",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  unpaid: "Menunggu pembayaran",
  paid: "Lunas",
  expired: "Kedaluwarsa",
  failed: "Gagal",
};

/** Teks utama hasil pembayaran di halaman /checkout/selesai. */
export function paymentHeadline(paymentStatus: PaymentStatus): string {
  if (paymentStatus === "paid") return "Pembayaran berhasil";
  if (paymentStatus === "unpaid") return "Menunggu pembayaran";
  return "Pembayaran tidak berhasil, pesanan dibatalkan";
}
