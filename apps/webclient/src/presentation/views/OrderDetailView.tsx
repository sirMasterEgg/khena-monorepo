"use client";

import Link from "next/link";
import { hasShipping } from "@/application/order/order.use-cases";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/domain/order/order-status";
import { useOrder } from "../hooks/orders";
import { formatDateTime, formatRupiah } from "../lib/format";

export function OrderDetailView({ invoice }: { invoice: string }) {
  const { data: order, isLoading } = useOrder(invoice);
  if (isLoading) return <p className="py-10 text-center text-stone-500">Memuat…</p>;
  if (!order) {
    return (
      <div className="py-12 text-center">
        <p>Pesanan tidak ditemukan di perangkat ini.</p>
        <Link href="/pesanan" className="mt-3 inline-block underline">
          Kembali ke pesanan
        </Link>
      </div>
    );
  }
  // `shipping` hanya ada di respons endpoint `me` (login); track publik tanpa alamat.
  const shipping = hasShipping(order) ? order.shipping : null;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">{order.invoiceNumber}</h1>
      <p className="text-sm text-stone-600">{formatDateTime(order.orderDate)}</p>
      <p>
        Status: <b data-testid="order-status">{ORDER_STATUS_LABEL[order.status]}</b> · Pembayaran:{" "}
        <b>{PAYMENT_STATUS_LABEL[order.paymentStatus]}</b>
      </p>
      {order.trackingNumber && (
        <p>
          Nomor resi: <b>{order.trackingNumber}</b>
        </p>
      )}
      {order.paymentUrl && (
        <a
          href={order.paymentUrl}
          className="inline-block rounded bg-stone-900 px-5 py-2 text-white"
        >
          Bayar sekarang
        </a>
      )}
      <ul className="divide-y rounded border">
        {order.items.map((item) => (
          <li key={item.id} className="flex justify-between p-3 text-sm">
            <span>
              {item.productName}
              {item.colorName ? ` (${item.colorName})` : ""} × {item.quantity}
            </span>
            <span>{formatRupiah(item.lineTotal)}</span>
          </li>
        ))}
        <li className="flex justify-between p-3 text-sm">
          <span>Ongkir</span>
          <span>{formatRupiah(order.shippingAmount)}</span>
        </li>
        <li className="flex justify-between p-3 font-semibold">
          <span>Total</span>
          <span>{formatRupiah(order.total)}</span>
        </li>
      </ul>
      {shipping && (
        <div className="rounded border p-3 text-sm" data-testid="shipping-address">
          <p className="font-medium">Alamat pengiriman</p>
          <p>
            {shipping.recipientName} · {shipping.phone}
          </p>
          <p>
            {shipping.address}, {shipping.city}, {shipping.province} {shipping.postalCode}
          </p>
        </div>
      )}
    </div>
  );
}
