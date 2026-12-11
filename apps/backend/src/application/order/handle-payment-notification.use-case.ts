import { orderPaidNotification } from "../../domain/notification/notification";
import { mapMidtransStatus } from "../../domain/order/order";
import { BusinessRuleError, ForbiddenError, NotFoundError } from "../../domain/shared/errors";
import type { Clock } from "../ports/clock.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { AppLogger } from "../ports/logger.port";
import type { PaymentGateway } from "../ports/payment-gateway.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { cancelOrderAndRestoreStock } from "./cancel-order";

export interface PaymentNotificationInput {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
  transaction_status: string;
  fraud_status?: string;
  payment_type?: string;
}

export class HandlePaymentNotificationUseCase
  implements UseCase<PaymentNotificationInput, { handled: boolean }>
{
  readonly name = "order.payment.handle_notification";

  constructor(
    private readonly deps: {
      payments: PaymentGateway;
      clock: Clock;
      ids: IdGenerator;
      uow: UnitOfWork;
      logger: AppLogger;
    },
  ) {}

  async execute(
    input: PaymentNotificationInput,
    ctx: ActionContext,
  ): Promise<{ handled: boolean }> {
    // 1. Signature (sha512 dengan server key). Salah → 403.
    const valid = this.deps.payments.verifySignature({
      orderId: input.order_id,
      statusCode: input.status_code,
      grossAmount: input.gross_amount,
      signatureKey: input.signature_key,
    });
    if (!valid) throw new ForbiddenError("invalid signature");

    // 2. Status yang tidak relevan diabaikan (tetap 200 supaya Midtrans tidak mengulang).
    const mapped = mapMidtransStatus(input.transaction_status, input.fraud_status);
    if (mapped === "ignore") return { handled: false };

    const now = this.deps.clock.now();
    return this.deps.uow.run(async (repos) => {
      // 3. Kunci baris order: dua notifikasi bersamaan diproses berurutan (idempoten).
      const order = await repos.orders.findByInvoiceForUpdate(input.order_id);
      if (!order) throw new NotFoundError("order not found");

      // 4. Jumlah harus sama dengan total order.
      if (Number(input.gross_amount) !== order.total) {
        this.deps.logger.error(
          {
            type: "payment",
            requestId: ctx.requestId,
            invoiceNumber: order.invoiceNumber,
            expected: order.total,
            received: input.gross_amount,
          },
          "midtrans amount mismatch",
        );
        throw new BusinessRuleError("amount mismatch");
      }

      if (mapped === "paid") {
        if (order.paymentStatus === "paid") return { handled: true };
        if (order.status === "cancelled") {
          // Stok sudah dikembalikan dan order tidak dihidupkan lagi: pengembalian dana manual.
          this.deps.logger.error(
            { type: "payment", requestId: ctx.requestId, invoiceNumber: order.invoiceNumber },
            "payment received for cancelled order, manual refund required",
          );
          return { handled: true };
        }
        await repos.orders.update(
          order.id,
          { paymentStatus: "paid", paidAt: now, paymentType: input.payment_type ?? null },
          ctx.actor,
        );
        // Hanya di cabang yang benar-benar mengubah status: notifikasi Midtrans ganda tidak dobel.
        await repos.notifications.create(
          orderPaidNotification(this.deps.ids.next(), order),
          ctx.actor,
        );
        return { handled: true };
      }

      // failed / expired: hanya kalau belum ada keputusan pembayaran.
      if (order.paymentStatus !== "unpaid") return { handled: true };
      if (order.status === "cancelled") {
        // Sudah dibatalkan (mis. oleh admin) dan stok sudah kembali: jangan kembalikan dua kali.
        await repos.orders.update(order.id, { paymentStatus: mapped }, ctx.actor);
        return { handled: true };
      }
      await cancelOrderAndRestoreStock(repos, this.deps.ids, order, {
        reason: `payment ${mapped}`,
        paymentStatus: mapped,
        now,
        actor: ctx.actor,
      });
      return { handled: true };
    });
  }
}
