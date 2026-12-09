"use client";

import { useQueries } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import { loadOrder } from "@/application/order/order.use-cases";
import type { OrderBookmark } from "@/application/ports/order-bookmark-storage.port";
import { containerClient } from "@/container.client";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/domain/order/order-status";
import { useMyOrders } from "../hooks/orders";
import { formatDateTime, formatRupiah } from "../lib/format";

function DeviceOrders() {
  const [bookmarks, setBookmarks] = useState<OrderBookmark[]>([]);
  useEffect(() => setBookmarks(containerClient.bookmarks.list()), []);
  const results = useQueries({
    queries: bookmarks.map((b) => ({
      queryKey: ["bookmark-order", b.invoiceNumber],
      queryFn: () => loadOrder(containerClient, b.invoiceNumber, false),
    })),
  });
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-lg font-semibold">Pesanan di perangkat ini</h2>
      {bookmarks.length === 0 ? (
        <p className="text-stone-500">Belum ada pesanan di perangkat ini.</p>
      ) : (
        <ul className="divide-y rounded border" data-testid="device-orders">
          {bookmarks.map((b, i) => {
            const order = results[i]?.data;
            return (
              <li key={b.invoiceNumber} className="flex items-center justify-between p-3">
                <Link href={`/pesanan/${b.invoiceNumber}`} className="font-medium underline">
                  {b.invoiceNumber}
                </Link>
                <span className="text-sm text-stone-600">
                  {order
                    ? `${ORDER_STATUS_LABEL[order.status]} · ${PAYMENT_STATUS_LABEL[order.paymentStatus]} · ${formatRupiah(order.total)}`
                    : "Memuat…"}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function OrdersView() {
  const { user } = containerClient.auth.useSession();
  const [page, setPage] = useState(1);
  const mine = useMyOrders(page, Boolean(user));
  return (
    <div>
      {user && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Pesanan akun saya</h2>
          {mine.data && mine.data.data.length === 0 && (
            <p className="text-stone-500">Belum ada pesanan.</p>
          )}
          <ul className="divide-y rounded border" data-testid="my-orders">
            {mine.data?.data.map((o) => (
              <li key={o.invoiceNumber} className="flex items-center justify-between p-3">
                <div>
                  <Link href={`/pesanan/${o.invoiceNumber}`} className="font-medium underline">
                    {o.invoiceNumber}
                  </Link>
                  <p className="text-xs text-stone-500">
                    {formatDateTime(o.orderDate)} · {o.itemCount} item
                  </p>
                </div>
                <span className="text-sm text-stone-600">
                  {ORDER_STATUS_LABEL[o.status]} · {PAYMENT_STATUS_LABEL[o.paymentStatus]} ·{" "}
                  {formatRupiah(o.total)}
                </span>
              </li>
            ))}
          </ul>
          {mine.data && mine.data.meta.totalPages > 1 && (
            <div className="mt-3 flex gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="rounded border px-3 py-1 disabled:opacity-40"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={page >= mine.data.meta.totalPages}
                onClick={() => setPage(page + 1)}
                className="rounded border px-3 py-1 disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          )}
        </section>
      )}
      <DeviceOrders />
    </div>
  );
}
