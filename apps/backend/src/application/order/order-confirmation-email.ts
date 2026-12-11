import type { MailMessage } from "../ports/mailer.port";

export interface OrderConfirmationEmailInput {
  to: string;
  buyerName: string;
  invoiceNumber: string;
  items: { productName: string; colorName: string | null; quantity: number; lineTotal: number }[];
  subtotal: number;
  shippingAmount: number;
  discountAmount: number;
  total: number;
  /** URL Snap Midtrans; null → baris bayar tidak ditulis. */
  paymentUrl: string | null;
  paymentExpiresAt: Date;
  trackUrl: string;
}

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const jakartaTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  dateStyle: "long",
  timeStyle: "short",
});

const PRIVACY_NOTE =
  "Keep this email private. Anyone with the tracking link can see the status of this order.";

/** `${storefrontUrl}/account/orders/<invoice>?token=<token>`; invoice dan token di-encode. */
export function orderTrackUrl(storefrontUrl: string, invoiceNumber: string, token: string): string {
  const origin = storefrontUrl.replace(/\/+$/, "");
  return `${origin}/account/orders/${encodeURIComponent(invoiceNumber)}?token=${encodeURIComponent(token)}`;
}

/** Nama produk berasal dari admin dan nama pembeli dari form publik: tanpa escape bisa disisipi HTML. */
function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const link = (url: string) => `<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>`;

/** Hanya ringkasan order: alamat, telepon, dan catatan pengiriman sengaja tidak ikut. */
export function buildOrderConfirmationEmail(input: OrderConfirmationEmailInput): MailMessage {
  const greeting = `Hi ${input.buyerName},`;
  const thanks = `Thank you for shopping with Khena. We have received your order ${input.invoiceNumber}.`;
  const items = input.items.map((item) => {
    const color = item.colorName ? ` (${item.colorName})` : "";
    return `${item.productName}${color} x ${item.quantity}: ${rupiah.format(item.lineTotal)}`;
  });
  const totals = [
    `Subtotal: ${rupiah.format(input.subtotal)}`,
    `Shipping: ${rupiah.format(input.shippingAmount)}`,
    ...(input.discountAmount > 0 ? [`Discount: -${rupiah.format(input.discountAmount)}`] : []),
    `Total: ${rupiah.format(input.total)}`,
  ];
  const payPrompt = `Complete your payment before ${jakartaTime.format(input.paymentExpiresAt)} WIB:`;
  const trackPrompt = "Track your order from any device:";

  const text = [
    greeting,
    "",
    thanks,
    "",
    ...items.map((item) => `- ${item}`),
    ...totals,
    "",
    ...(input.paymentUrl ? [payPrompt, input.paymentUrl, ""] : []),
    trackPrompt,
    input.trackUrl,
    "",
    PRIVACY_NOTE,
    "",
    "Khena",
  ].join("\n");

  const html = [
    `<p>${escapeHtml(greeting)}</p>`,
    `<p>${escapeHtml(thanks)}</p>`,
    `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`,
    `<p>${totals.map(escapeHtml).join("<br>")}</p>`,
    ...(input.paymentUrl ? [`<p>${escapeHtml(payPrompt)}<br>${link(input.paymentUrl)}</p>`] : []),
    `<p>${trackPrompt}<br>${link(input.trackUrl)}</p>`,
    `<p>${PRIVACY_NOTE}</p>`,
    "<p>Khena</p>",
  ].join("\n");

  return { to: input.to, subject: `Your Khena order ${input.invoiceNumber}`, text, html };
}
