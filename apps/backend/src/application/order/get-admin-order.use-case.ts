import type { AdminOrderDetailDto } from "@khena/shared";
import type { OrderRepository } from "../../domain/order/order.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { UseCase } from "../shared/use-case";
import { type AdminOrderDetailDeps, buildAdminOrderDetail } from "./admin-order-detail";

export class GetAdminOrderUseCase implements UseCase<{ id: string }, AdminOrderDetailDto> {
  readonly name = "order.admin.get";

  constructor(private readonly deps: { orders: OrderRepository } & AdminOrderDetailDeps) {}

  async execute(input: { id: string }): Promise<AdminOrderDetailDto> {
    const order = await this.deps.orders.findById(input.id);
    if (!order) throw new NotFoundError("order not found");
    return buildAdminOrderDetail(this.deps, order);
  }
}
