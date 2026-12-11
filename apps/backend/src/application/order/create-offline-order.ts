import type {
  DeliveryTimeSlot,
  OrderChannel,
  OrderStatus,
  PaymentMethod,
  StockMovementReason,
} from "@khena/shared";
import {
  buildInvoiceNumber,
  calculateTotals,
  invoicePeriod,
  type OrderWithItems,
} from "../../domain/order/order";
import type { Actor } from "../../domain/shared/actor";
import { BusinessRuleError, NotFoundError } from "../../domain/shared/errors";
import { appendStockMovements } from "../catalog/stock-movements";
import type { IdGenerator } from "../ports/id-generator.port";
import type { Repositories } from "../ports/unit-of-work.port";
import { evaluatePromoForCart } from "../promo/evaluate-promo-for-cart";
import type { PurchasableLine } from "./load-purchasable-lines";

/** Nama pembeli untuk transaksi POS tanpa customer. */
export const WALK_IN_BUYER_NAME = "Walk-in customer";

export interface OfflineOrderParams {
  channel: Extract<OrderChannel, "order_sales" | "pos">;
  /** Awalan nomor invoice: "SO" atau "POS". */
  prefix: "SO" | "POS";
  /** Alasan ledger saat stok dipotong. */
  reason: Extract<StockMovementReason, "order_sales" | "pos">;
  status: OrderStatus;
  /** Order sales: false (belum dipacking). POS: null. */
  isPacked: boolean | null;
  lines: PurchasableLine[];
  customerId: string | null;
  orderDate: Date;
  now: Date;
  paymentMethod: PaymentMethod;
  cashierName: string | null;
  note: string | null;
  promoCode: string | null;
  shippingAmount: number;
  shipping: { address: string; city: string; province: string; postalCode: string } | null;
  deliveryDate: string | null;
  deliveryTimeSlot: DeliveryTimeSlot | null;
  deliveryNotes: string | null;
}

/** Pesan stok kurang untuk semua SKU yang gagal sekaligus. */
export function assertEnoughStock(
  lines: readonly PurchasableLine[],
  balances: ReadonlyMap<string, number>,
): void {
  const short = lines.filter((line) => (balances.get(line.variantId) ?? 0) < line.quantity);
  if (short.length > 0) {
    throw new BusinessRuleError(`insufficient stock for ${short.map((l) => l.sku).join(", ")}`);
  }
}

/**
 * Inti pembuatan order offline (order sales dan POS). WAJIB dipanggil di dalam `uow.run`:
 * kunci varian → cek stok → nomor invoice → promo → order + item → ledger.
 * Order offline langsung `paid` karena pembayaran terjadi di luar sistem.
 */
export async function createOfflineOrder(
  repos: Repositories,
  ids: IdGenerator,
  p: OfflineOrderParams,
  actor: Actor,
): Promise<OrderWithItems> {
  const customer = p.customerId ? await repos.customers.findById(p.customerId) : null;
  if (p.customerId && !customer) throw new NotFoundError("customer not found");

  // Urut id (lockForUpdate) supaya transaksi bersamaan tidak saling menunggu dalam urutan berbeda.
  await repos.variants.lockForUpdate(p.lines.map((l) => l.variantId));
  assertEnoughStock(p.lines, await repos.stock.balances(p.lines.map((l) => l.variantId)));

  const sequence = await repos.invoiceSequences.next(p.prefix, invoicePeriod(p.orderDate), actor);
  const subtotal = calculateTotals(p.lines, 0).subtotal;
  const promo = p.promoCode
    ? await evaluatePromoForCart(repos, {
        code: p.promoCode,
        lines: p.lines,
        subtotal,
        customerId: p.customerId,
        email: customer?.email ?? null,
        now: p.now,
        lock: true,
      })
    : null;
  const discountAmount = promo ? (promo.freeShipping ? p.shippingAmount : promo.discountAmount) : 0;
  const { total } = calculateTotals(p.lines, p.shippingAmount, discountAmount);

  const orderId = ids.next();
  const created = await repos.orders.create(
    {
      id: orderId,
      invoiceNumber: buildInvoiceNumber(p.prefix, p.orderDate, sequence),
      channel: p.channel,
      orderDate: p.orderDate,
      status: p.status,
      paymentStatus: "paid",
      userId: null,
      customerId: customer?.id ?? null,
      buyerName: customer?.name ?? WALK_IN_BUYER_NAME,
      buyerEmail: customer?.email ?? null,
      buyerPhone: customer?.phone ?? null,
      shippingAddress: p.shipping?.address ?? null,
      shippingCity: p.shipping?.city ?? null,
      shippingProvince: p.shipping?.province ?? null,
      shippingPostalCode: p.shipping?.postalCode ?? null,
      deliveryNotes: p.deliveryNotes,
      courierCode: null,
      courierService: null,
      trackingNumber: null,
      subtotal,
      shippingAmount: p.shippingAmount,
      discountId: promo?.discountId ?? null,
      discountCode: promo?.code ?? null,
      discountAmount,
      total,
      paymentProvider: null,
      paymentToken: null,
      paymentUrl: null,
      paymentType: null,
      paymentExpiresAt: null,
      paidAt: p.now,
      cancelledAt: null,
      cancelReason: null,
      adminNote: null,
      trackingTokenHash: null,
      paymentMethod: p.paymentMethod,
      cashierName: p.cashierName,
      note: p.note,
      marketplaceName: null,
      deliveryDate: p.deliveryDate,
      deliveryTimeSlot: p.deliveryTimeSlot,
    },
    p.lines.map((line) => ({
      id: ids.next(),
      orderId,
      variantId: line.variantId,
      sku: line.sku,
      productName: line.productName,
      colorName: line.colorName,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
      lineTotal: line.unitPrice * line.quantity,
      isPacked: p.isPacked,
      unitCost: line.capitalPrice,
    })),
    actor,
  );
  await appendStockMovements(
    repos,
    p.lines.map((line) => ({
      id: ids.next(),
      variantId: line.variantId,
      quantity: -line.quantity,
      reason: p.reason,
      referenceId: orderId,
      note: null,
    })),
    { actor },
    ids,
  );
  // Order yang langsung selesai (POS) memperbarui statistik customer saat itu juga.
  if (p.status === "completed" && customer) {
    await repos.customers.recordCompletedOrder(customer.id, total, p.orderDate, actor);
  }
  return created;
}
