import type { MyOrderDetailDto } from "@khena/shared";
import type { OrderRepository } from "../../domain/order/order.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { Clock } from "../ports/clock.port";
import type { UseCase } from "../shared/use-case";
import { toMyOrderDetailDto } from "./order.mappers";

export class GetMyOrderUseCase
  implements UseCase<{ userId: string; invoiceNumber: string }, MyOrderDetailDto>
{
  readonly name = "order.my.get";

  constructor(private readonly deps: { orders: OrderRepository; clock: Clock }) {}

  async execute(input: { userId: string; invoiceNumber: string }): Promise<MyOrderDetailDto> {
    const order = await this.deps.orders.findByInvoice(input.invoiceNumber);
    // Order milik user lain diperlakukan sama dengan tidak ada.
    if (!order || order.userId !== input.userId) throw new NotFoundError("order not found");
    return toMyOrderDetailDto(order, this.deps.clock.now());
  }
}
