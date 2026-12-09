"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { paymentHeadline } from "@/domain/order/order-status";
import { useOrder } from "../hooks/orders";
import { formatRupiah } from "../lib/format";

export function CheckoutDoneView() {
  const invoice = useSearchParams().get("order_id") ?? "";
  const { data: order, isLoading } = useOrder(invoice, { refetchUnpaid: true });

  if (!invoice || (!isLoading && !order)) {
    return (
      <div className="py-12 text-center">
        <p>Pesanan tidak ditemukan di perangkat ini.</p>
        <Link href="/pesanan" className="mt-3 inline-block underline">
          Lihat pesanan
        </Link>
      </div>
    );
  }
  if (!order) return <p className="py-10 text-center text-stone-500">Memuat…</p>;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold" data-testid="payment-headline">
        {paymentHeadline(order.paymentStatus)}
      </h1>
      <p className="text-stone-600">
        Nomor pesanan: <b>{order.invoiceNumber}</b>
      </p>
      {order.paymentStatus === "unpaid" && order.paymentUrl && (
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
      <Link href="/pesanan" className="underline">
        Lihat semua pesanan
      </Link>
    </div>
  );
}
