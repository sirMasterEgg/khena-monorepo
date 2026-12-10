"use client";

import { useSearchParams } from "next/navigation";
import { hasShipping } from "@/application/order/order.use-cases";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/domain/order/order-status";
import { Button } from "@/presentation/components/ui/button";
import { Container } from "@/presentation/components/ui/container";
import { Eyebrow } from "@/presentation/components/ui/eyebrow";
import { TextLink } from "@/presentation/components/ui/text-link";
import { useOrder } from "@/presentation/hooks/orders";
import { formatIDR, formatOrderDate } from "@/presentation/lib/format";

/**
 * Detail satu order. Login: endpoint `me` (memuat alamat). Tanpa login: pelacakan guest lewat
 * `?token=` di tautan atau bookmark perangkat ini (tanpa alamat).
 */
export function OrderDetail({ invoice }: { invoice: string }) {
  const token = useSearchParams().get("token") ?? undefined;
  const { data: order, isLoading } = useOrder(invoice, { token });

  if (isLoading) {
    return <Container className="py-24" aria-hidden="true" />;
  }

  if (!order) {
    return (
      <Container className="py-24 text-center">
        <h1 className="font-display text-h3">Order not found</h1>
        <p className="mx-auto mt-4 max-w-sm text-sm text-muted">
          We could not find this order on this device. Sign in to see the orders of your account.
        </p>
        <div className="mt-8">
          <TextLink href="/account?tab=orders">BACK TO ORDERS</TextLink>
        </div>
      </Container>
    );
  }

  // `shipping` hanya ada di respons endpoint `me` (login); pelacakan guest tanpa alamat.
  const shipping = hasShipping(order) ? order.shipping : null;

  return (
    <Container className="py-16 lg:py-24">
      <Eyebrow>Order</Eyebrow>
      <h1 className="mt-4 font-display text-h1">{order.invoiceNumber}</h1>
      <p className="mt-3 text-sm text-muted">{formatOrderDate(order.orderDate)}</p>

      <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-2 text-sm">
        <p>
          <span className="text-muted">Status </span>
          <span data-testid="order-status">{ORDER_STATUS_LABEL[order.status]}</span>
        </p>
        <p>
          <span className="text-muted">Payment </span>
          <span data-testid="payment-status">{PAYMENT_STATUS_LABEL[order.paymentStatus]}</span>
        </p>
        {order.trackingNumber ? (
          <p>
            <span className="text-muted">Tracking number </span>
            <span>{order.trackingNumber}</span>
          </p>
        ) : null}
      </div>

      {order.paymentUrl ? (
        <Button href={order.paymentUrl} variant="dark" size="lg" className="mt-8">
          Pay Now
        </Button>
      ) : null}

      <div className="mt-12 grid grid-cols-1 gap-16 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <h2 className="text-xs uppercase tracking-label text-muted">Pieces</h2>
          <ul className="mt-4 divide-y divide-hairline border-y border-hairline">
            {order.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-4 py-4 text-sm">
                <span>
                  {item.productName}
                  {item.colorName ? <span className="text-muted"> · {item.colorName}</span> : null}
                  <span className="text-muted"> × {item.quantity}</span>
                </span>
                <span>{formatIDR(item.lineTotal)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-xs uppercase tracking-label text-muted">Summary</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd>{formatIDR(order.subtotal)}</dd>
            </div>
            {order.discountAmount > 0 ? (
              <div className="flex justify-between">
                <dt>Discount</dt>
                <dd>-{formatIDR(order.discountAmount)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between">
              <dt>Delivery</dt>
              <dd>{formatIDR(order.shippingAmount)}</dd>
            </div>
            <div className="flex justify-between border-t border-ink pt-3 text-base">
              <dt>Total</dt>
              <dd>{formatIDR(order.total)}</dd>
            </div>
          </dl>

          {shipping ? (
            <div className="mt-10 text-sm" data-testid="shipping-address">
              <h2 className="text-xs uppercase tracking-label text-muted">Delivery address</h2>
              <p className="mt-4">{shipping.recipientName}</p>
              <p className="text-muted">{shipping.phone}</p>
              <p className="mt-2 text-muted">
                {shipping.address}, {shipping.city}, {shipping.province} {shipping.postalCode}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </Container>
  );
}
