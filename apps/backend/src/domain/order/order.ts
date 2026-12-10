import type {
  DeliveryTimeSlot,
  OrderChannel,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "@khena/shared";
import { BusinessRuleError } from "../shared/errors";

export interface Order {
  id: string;
  invoiceNumber: string;
  channel: OrderChannel;
  orderDate: Date;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  userId: string | null;
  customerId: string | null;
  buyerName: string;
  // Null hanya untuk kanal offline (lihat assertOnlineOrderFields).
  buyerEmail: string | null;
  buyerPhone: string | null;
  shippingAddress: string | null;
  shippingCity: string | null;
  shippingProvince: string | null;
  shippingPostalCode: string | null;
  deliveryNotes: string | null;
  courierCode: string | null;
  courierService: string | null;
  trackingNumber: string | null;
  subtotal: number;
  shippingAmount: number;
  discountId: string | null;
  /** Snapshot kode promo saat checkout. */
  discountCode: string | null;
  discountAmount: number;
  total: number;
  paymentProvider: string | null;
  paymentToken: string | null;
  paymentUrl: string | null;
  paymentType: string | null;
  paymentExpiresAt: Date | null;
  paidAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  adminNote: string | null;
  trackingTokenHash: string | null;
  paymentMethod: PaymentMethod | null;
  cashierName: string | null;
  note: string | null;
  marketplaceName: string | null;
  /** Tanggal kirim (YYYY-MM-DD, kalender Jakarta). */
  deliveryDate: string | null;
  deliveryTimeSlot: DeliveryTimeSlot | null;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  variantId: string;
  sku: string;
  productName: string;
  colorName: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  /** Hanya order sales: sudah dipacking atau belum. Null = tidak relevan. */
  isPacked: boolean | null;
  /** Snapshot HPP varian saat order dibuat; null untuk order lama / online. */
  unitCost: number | null;
}

export interface OrderWithItems extends Order {
  items: OrderItem[];
}

/** Transisi status yang diizinkan. */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export function assertCanTransition(
  order: { status: OrderStatus; paymentStatus: PaymentStatus },
  to: OrderStatus,
  input: { trackingNumber?: string | null },
): void {
  if (order.status === to) {
    throw new BusinessRuleError(`order already in status ${to}`);
  }
  if (!ORDER_TRANSITIONS[order.status].includes(to)) {
    throw new BusinessRuleError(`cannot change status from ${order.status} to ${to}`);
  }
  if (order.paymentStatus !== "paid" && to !== "cancelled") {
    throw new BusinessRuleError("unpaid order can only be cancelled");
  }
  if (to === "shipped" && !input.trackingNumber?.trim()) {
    throw new BusinessRuleError("tracking number is required");
  }
}

/** Kolom yang wajib terisi untuk order online (di DB semuanya nullable demi kanal offline). */
export function assertOnlineOrderFields(order: {
  channel: OrderChannel;
  buyerEmail: string | null;
  buyerPhone: string | null;
  shippingAddress: string | null;
  shippingCity: string | null;
  shippingProvince: string | null;
  shippingPostalCode: string | null;
  paymentProvider: string | null;
  trackingTokenHash: string | null;
}): void {
  if (order.channel !== "online") return;
  const required = [
    order.buyerEmail,
    order.buyerPhone,
    order.shippingAddress,
    order.shippingCity,
    order.shippingProvince,
    order.shippingPostalCode,
    order.paymentProvider,
    order.trackingTokenHash,
  ];
  if (required.some((v) => v === null || v === "")) {
    throw new BusinessRuleError("online order requires buyer, shipping, and payment fields");
  }
}

/** Order yang sudah selesai / dibatalkan tidak boleh diubah lagi. */
function assertEditable(status: OrderStatus, action: "pack item" | "edit"): void {
  if (status === "completed" || status === "cancelled") {
    throw new BusinessRuleError(`cannot ${action} on ${status} order`);
  }
}

export function assertCanPackItem(order: { status: OrderStatus }): void {
  assertEditable(order.status, "pack item");
}

export function assertCanEditDetails(order: { status: OrderStatus }): void {
  assertEditable(order.status, "edit");
}

/** Baris order offline: tidak kosong dan tidak ada SKU ganda. */
export function assertOfflineItems(items: readonly { sku: string }[]): void {
  if (items.length < 1) throw new BusinessRuleError("items must not be empty");
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.sku)) throw new BusinessRuleError("duplicate product in items");
    seen.add(item.sku);
  }
}

/** total = subtotal - potongan + ongkir. Potongan tidak boleh melebihi subtotal + ongkir. */
export function calculateTotals(
  lines: { unitPrice: number; quantity: number }[],
  shippingAmount: number,
  discountAmount = 0,
): { subtotal: number; total: number } {
  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  if (discountAmount < 0 || discountAmount > subtotal + shippingAmount) {
    throw new BusinessRuleError("invalid discount amount");
  }
  return { subtotal, total: subtotal - discountAmount + shippingAmount };
}

/** Periode nomor invoice (UTC), mis. "202612". */
export function invoicePeriod(date: Date): string {
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** "WEB-202612-0001": nomor minimal 4 digit, bulan UTC. */
export function buildInvoiceNumber(prefix: string, date: Date, n: number): string {
  return `${prefix}-${invoicePeriod(date)}-${String(n).padStart(4, "0")}`;
}

export const MAX_CHECKOUT_LINES = 20;
export const MAX_LINE_QUANTITY = 99;

export function assertCheckoutItems(items: readonly { sku: string; quantity: number }[]): void {
  if (items.length < 1) throw new BusinessRuleError("invalid quantity");
  if (items.length > MAX_CHECKOUT_LINES) throw new BusinessRuleError("too many items");
  const seen = new Set<string>();
  for (const item of items) {
    if (
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > MAX_LINE_QUANTITY
    ) {
      throw new BusinessRuleError("invalid quantity");
    }
    if (seen.has(item.sku)) throw new BusinessRuleError(`duplicate item: ${item.sku}`);
    seen.add(item.sku);
  }
}

export function normalizePostalCode(code: string): string {
  const trimmed = code.trim();
  if (!/^[0-9]{5}$/.test(trimmed)) throw new BusinessRuleError("invalid postal code");
  return trimmed;
}

/** Status transaksi Midtrans → status pembayaran kita. */
export function mapMidtransStatus(
  transactionStatus: string,
  fraudStatus?: string,
): "paid" | "failed" | "expired" | "ignore" {
  if (transactionStatus === "settlement") return "paid";
  if (transactionStatus === "capture") return fraudStatus === "accept" ? "paid" : "ignore";
  if (transactionStatus === "deny" || transactionStatus === "cancel") return "failed";
  if (transactionStatus === "expire") return "expired";
  return "ignore";
}
