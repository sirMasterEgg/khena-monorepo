import type { AdminOrderDetailDto, OrderStatus } from "@khena/shared";
import { assertCanTransition } from "../../domain/order/order";
import { NotFoundError } from "../../domain/shared/errors";
import type { Clock } from "../ports/clock.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { AppLogger } from "../ports/logger.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { type AdminOrderDetailDeps, buildAdminOrderDetail } from "./admin-order-detail";
import { cancelOrderAndRestoreStock } from "./cancel-order";

export interface UpdateOrderStatusInput {
  id: string;
  status: OrderStatus;
  trackingNumber?: string | null;
  adminNote?: string | null;
}

export class UpdateOrderStatusUseCase
  implements UseCase<UpdateOrderStatusInput, AdminOrderDetailDto>
{
  readonly name = "order.admin.update_status";

  constructor(
    private readonly deps: {
      clock: Clock;
      ids: IdGenerator;
      uow: UnitOfWork;
      logger: AppLogger;
    } & AdminOrderDetailDeps,
  ) {}

  async execute(input: UpdateOrderStatusInput, ctx: ActionContext): Promise<AdminOrderDetailDto> {
    const updated = await this.deps.uow.run(async (repos) => {
      // Kunci baris order: perubahan status admin dan webhook Midtrans tidak berebut.
      const order = await repos.orders.findByIdForUpdate(input.id);
      if (!order) throw new NotFoundError("order not found");
      assertCanTransition(order, input.status, { trackingNumber: input.trackingNumber });

      const adminNote = input.adminNote !== undefined ? { adminNote: input.adminNote } : {};
      if (input.status === "cancelled") {
        if (order.paymentStatus === "paid") {
          // Refund di luar sistem; transaksi di Midtrans tidak ikut dibatalkan.
          this.deps.logger.warn(
            { type: "order", requestId: ctx.requestId, invoiceNumber: order.invoiceNumber },
            "paid order cancelled, manual refund required",
          );
        }
        await cancelOrderAndRestoreStock(repos, this.deps.ids, order, {
          reason: "cancelled by admin",
          now: this.deps.clock.now(),
          actor: ctx.actor,
        });
        if (input.adminNote !== undefined)
          await repos.orders.update(order.id, adminNote, ctx.actor);
      } else {
        if (input.status === "completed" && order.customerId) {
          // Statistik customer diperbarui sekali, di transaksi yang sama (completed adalah status akhir).
          await repos.customers.recordCompletedOrder(
            order.customerId,
            order.total,
            order.orderDate,
            ctx.actor,
          );
        }
        await repos.orders.update(
          order.id,
          {
            status: input.status,
            ...(input.status === "shipped"
              ? { trackingNumber: input.trackingNumber?.trim() ?? null }
              : {}),
            ...adminNote,
          },
          ctx.actor,
        );
      }
      return repos.orders.findById(order.id);
    });
    if (!updated) throw new NotFoundError("order not found");
    return buildAdminOrderDetail(this.deps, updated);
  }
}
