import type { OrderChannel, PaymentStatus, StockMovementReason } from "@khena/shared";
import type { OrderWithItems } from "../../domain/order/order";
import type { Actor } from "../../domain/shared/actor";
import { appendStockMovements } from "../catalog/stock-movements";
import type { IdGenerator } from "../ports/id-generator.port";
import type { Repositories } from "../ports/unit-of-work.port";

/** Alasan ledger saat order dibatalkan, berpasangan dengan alasan pemotongan stok per kanal. */
export function cancelReasonFor(channel: OrderChannel): StockMovementReason {
  if (channel === "order_sales") return "order_sales_cancel";
  if (channel === "marketplace") return "marketplace_cancel";
  return "order_cancel";
}

/**
 * Membatalkan order dan mengembalikan stok (ledger `order_cancel` / `order_sales_cancel` / `marketplace_cancel` sesuai kanal) di transaksi yang sama.
 * Dipanggil di dalam `uow.run`. `paymentStatus` hanya diisi kalau ikut berubah.
 */
export async function cancelOrderAndRestoreStock(
  repos: Repositories,
  ids: IdGenerator,
  order: OrderWithItems,
  options: { reason: string; paymentStatus?: PaymentStatus; now: Date; actor: Actor },
): Promise<void> {
  await repos.orders.update(
    order.id,
    {
      status: "cancelled",
      cancelledAt: options.now,
      cancelReason: options.reason,
      ...(options.paymentStatus ? { paymentStatus: options.paymentStatus } : {}),
    },
    options.actor,
  );
  await appendStockMovements(
    repos,
    order.items.map((item) => ({
      id: ids.next(),
      variantId: item.variantId,
      quantity: item.quantity,
      reason: cancelReasonFor(order.channel),
      referenceId: order.id,
      note: null,
    })),
    options,
    ids,
  );
}
