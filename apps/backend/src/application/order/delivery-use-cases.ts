import type {
  DeliveryDayDto,
  DeliveryItemDto,
  DeliveryStatsDto,
  OrderStatus,
  OverdueDeliveryDto,
} from "@khena/shared";
import type { Order } from "../../domain/order/order";
import type { OrderRepository } from "../../domain/order/order.repository";
import { assertValidDate } from "../../domain/purchasing/purchase-order";
import { addDays, daysBetween, jakartaDay, mondayOf } from "../../domain/shared/calendar";
import type { Clock } from "../ports/clock.port";
import type { UseCase } from "../shared/use-case";

/** Pengiriman yang masih "hidup": belum completed dan belum cancelled. */
export const ACTIVE_DELIVERY_STATUSES: OrderStatus[] = ["pending", "processing", "shipped"];

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function dayNameOf(day: string): string {
  return DAY_NAMES[new Date(`${day}T00:00:00.000Z`).getUTCDay()] ?? "";
}

function toDeliveryItem(order: Order): DeliveryItemDto {
  return {
    id: order.id,
    invoiceNumber: order.invoiceNumber,
    status: order.status,
    customer: { id: order.customerId, name: order.buyerName, phone: order.buyerPhone },
    shippingDetail: {
      address: order.shippingAddress,
      city: order.shippingCity,
      province: order.shippingProvince,
      zipCode: order.shippingPostalCode,
      timeSlot: order.deliveryTimeSlot,
      notes: order.deliveryNotes,
      trackingNumber: order.trackingNumber,
    },
  };
}

export class DeliveryStatsUseCase implements UseCase<undefined, DeliveryStatsDto> {
  readonly name = "delivery.delivery.stats";
  constructor(private readonly deps: { orders: OrderRepository; clock: Clock }) {}

  async execute(): Promise<DeliveryStatsDto> {
    const today = jakartaDay(this.deps.clock.now());
    const monday = mondayOf(today);
    const [week, overdue] = await Promise.all([
      this.deps.orders.listDeliveries({
        statuses: ACTIVE_DELIVERY_STATUSES,
        fromDay: monday,
        toDay: addDays(monday, 6),
      }),
      this.deps.orders.listDeliveries({ statuses: ACTIVE_DELIVERY_STATUSES, beforeDay: today }),
    ]);
    return { thisWeek: week.length, overdue: overdue.length };
  }
}

/** Jadwal satu minggu (Senin-Minggu, Asia/Jakarta); tanpa `weekStart` = minggu ini. */
export class ListDeliveriesUseCase implements UseCase<{ weekStart?: string }, DeliveryDayDto[]> {
  readonly name = "delivery.delivery.list";
  constructor(private readonly deps: { orders: OrderRepository; clock: Clock }) {}

  async execute(input: { weekStart?: string }): Promise<DeliveryDayDto[]> {
    if (input.weekStart !== undefined) assertValidDate(input.weekStart);
    const monday = mondayOf(input.weekStart ?? jakartaDay(this.deps.clock.now()));
    const orders = await this.deps.orders.listDeliveries({
      statuses: ACTIVE_DELIVERY_STATUSES,
      fromDay: monday,
      toDay: addDays(monday, 6),
    });
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i);
      return {
        date,
        dayName: dayNameOf(date),
        deliveries: orders.filter((o) => o.deliveryDate === date).map(toDeliveryItem),
      };
    });
  }
}

export class ListOverdueDeliveriesUseCase implements UseCase<undefined, OverdueDeliveryDto[]> {
  readonly name = "delivery.delivery.overdue";
  constructor(private readonly deps: { orders: OrderRepository; clock: Clock }) {}

  async execute(): Promise<OverdueDeliveryDto[]> {
    const today = jakartaDay(this.deps.clock.now());
    const orders = await this.deps.orders.listDeliveries({
      statuses: ACTIVE_DELIVERY_STATUSES,
      beforeDay: today,
    });
    return orders.map((order) => {
      const deliveryDate = order.deliveryDate ?? today;
      return {
        ...toDeliveryItem(order),
        deliveryDate,
        daysOverdue: daysBetween(deliveryDate, today),
      };
    });
  }
}
