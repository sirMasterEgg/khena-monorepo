"use client";

import Link from "next/link";
import { useState } from "react";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/domain/order/order-status";
import { Button } from "@/presentation/components/ui/button";
import { useMyOrders } from "@/presentation/hooks/orders";
import { formatIDR, formatOrderDate } from "@/presentation/lib/format";

/** Tab "Orders" di /account: riwayat order user (GET /api/me/orders), berpaginasi. */
export function OrdersTab() {
  const [page, setPage] = useState(1);
  const orders = useMyOrders(page, true);

  if (orders.isPending) {
    return <p className="text-sm text-muted">Loading your orders…</p>;
  }
  if (orders.isError) {
    return (
      <p className="text-sm text-muted">
        Your orders are unavailable right now. Please try again shortly.
      </p>
    );
  }

  const { data: rows, meta } = orders.data;
  if (rows.length === 0) {
    return <p className="text-sm text-muted">Orders you place will appear here.</p>;
  }

  return (
    <div>
      <ul className="divide-y divide-hairline border-y border-hairline" data-testid="my-orders">
        {rows.map((order) => (
          <li key={order.invoiceNumber}>
            <Link
              href={`/account/orders/${order.invoiceNumber}`}
              className="flex flex-wrap items-center justify-between gap-4 py-5 transition-colors duration-300 ease-brand hover:text-accent"
            >
              <div>
                <p className="font-display text-xl">{order.invoiceNumber}</p>
                <p className="mt-1 text-xs text-muted">
                  {formatOrderDate(order.orderDate)} · {order.itemCount}{" "}
                  {order.itemCount === 1 ? "piece" : "pieces"}
                </p>
              </div>
              <div className="text-right text-sm">
                <p>{formatIDR(order.total)}</p>
                <p className="mt-1 text-xs uppercase tracking-label text-muted">
                  {ORDER_STATUS_LABEL[order.status]} · {PAYMENT_STATUS_LABEL[order.paymentStatus]}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {meta.totalPages > 1 ? (
        <div className="mt-6 flex items-center gap-4">
          <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="text-xs text-muted">
            Page {meta.page} of {meta.totalPages}
          </span>
          <Button disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      ) : null}
    </div>
  );
}
