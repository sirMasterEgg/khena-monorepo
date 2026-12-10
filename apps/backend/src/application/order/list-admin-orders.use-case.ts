import type {
  AdminOrderListItemDto,
  OrderChannel,
  OrderSort,
  OrderStatusFilter,
  PaymentStatus,
} from "@khena/shared";
import type { OrderRepository } from "../../domain/order/order.repository";
import { BusinessRuleError } from "../../domain/shared/errors";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import type { UseCase } from "../shared/use-case";
import { toAdminOrderListItemDto } from "./order.mappers";

export interface ListAdminOrdersInput extends PageQuery {
  /** Status asli, atau "awaiting_fulfillment" (pending + processing). */
  status?: OrderStatusFilter;
  channel?: OrderChannel;
  sort?: OrderSort;
  paymentStatus?: PaymentStatus;
  search?: string;
  /** "YYYY-MM-DD" (UTC), inklusif. */
  dateFrom?: string;
  dateTo?: string;
}

function parseDay(value: string | undefined, endOfDay: boolean): Date | undefined {
  if (value === undefined) return undefined;
  const date = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime())) {
    throw new BusinessRuleError("invalid date");
  }
  return date;
}

export class ListAdminOrdersUseCase
  implements UseCase<ListAdminOrdersInput, Paginated<AdminOrderListItemDto>>
{
  readonly name = "order.admin.list";

  constructor(private readonly deps: { orders: OrderRepository }) {}

  async execute(input: ListAdminOrdersInput): Promise<Paginated<AdminOrderListItemDto>> {
    const result = await this.deps.orders.listForAdmin({
      page: input.page,
      limit: input.limit,
      ...(input.status === "awaiting_fulfillment"
        ? { statuses: ["pending" as const, "processing" as const] }
        : { status: input.status }),
      channel: input.channel,
      sort: input.sort,
      paymentStatus: input.paymentStatus,
      search: input.search,
      dateFrom: parseDay(input.dateFrom, false),
      dateTo: parseDay(input.dateTo, true),
    });
    return { ...result, items: result.items.map(toAdminOrderListItemDto) };
  }
}
