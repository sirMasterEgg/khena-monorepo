import type { PaymentStatus } from "@khena/shared";
import type { OrderWithItems } from "../../domain/order/order";
import type { Actor } from "../../domain/shared/actor";
import type { IdGenerator } from "../ports/id-generator.port";
import type { Repositories } from "../ports/unit-of-work.port";

/**
 * Membatalkan order dan mengembalikan stok (ledger `order_cancel`) di transaksi yang sama.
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
  await repos.stock.append(
    order.items.map((item) => ({
      id: ids.next(),
      variantId: item.variantId,
      quantity: item.quantity,
      reason: "order_cancel" as const,
      referenceId: order.id,
      note: null,
    })),
    options.actor,
  );
}
