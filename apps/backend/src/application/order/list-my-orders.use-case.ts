import type { MyOrderSummaryDto } from "@khena/shared";
import type { OrderRepository } from "../../domain/order/order.repository";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import type { UseCase } from "../shared/use-case";
import { toMyOrderSummaryDto } from "./order.mappers";

export class ListMyOrdersUseCase
  implements UseCase<PageQuery & { userId: string }, Paginated<MyOrderSummaryDto>>
{
  readonly name = "order.my.list";

  constructor(private readonly deps: { orders: OrderRepository }) {}

  async execute(input: PageQuery & { userId: string }): Promise<Paginated<MyOrderSummaryDto>> {
    const result = await this.deps.orders.listByUser(input.userId, {
      page: input.page,
      limit: input.limit,
    });
    return { ...result, items: result.items.map(toMyOrderSummaryDto) };
  }
}
