import type { CustomerDetailDto, CustomerDto, CustomerListItemDto } from "@khena/shared";
import {
  CUSTOMER_ORDERS_LIMIT,
  type CustomerDetail,
  type CustomerWithSegment,
} from "../../../../application/customer/customer-use-cases";
import { toAdminOrderListItemDto } from "../../../../application/order/order.mappers";
import { averageOrder, type Customer } from "../../../../domain/customer/customer";

export function toCustomerDto(customer: Customer): CustomerDto {
  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
    totalOrder: customer.totalOrder,
    lifetimeValue: customer.lifetimeValue,
    lastOrderAt: customer.lastOrderAt?.toISOString() ?? null,
    joinedAt: customer.joinedAt.toISOString(),
    internalNotes: customer.internalNotes,
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
  };
}

export function toCustomerListItemDto(customer: CustomerWithSegment): CustomerListItemDto {
  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
    totalOrder: customer.totalOrder,
    lifetimeValue: customer.lifetimeValue,
    lastOrderAt: customer.lastOrderAt?.toISOString() ?? null,
    joinedAt: customer.joinedAt.toISOString(),
    segment: customer.segment,
  };
}

export function toCustomerDetailDto({ customer, orders }: CustomerDetail): CustomerDetailDto {
  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
    joinedAt: customer.joinedAt.toISOString(),
    internalNotes: customer.internalNotes,
    totalOrders: customer.totalOrder,
    lifetimeValue: customer.lifetimeValue,
    averageOrder: averageOrder(customer.totalOrder, customer.lifetimeValue),
    segment: customer.segment,
    orders: {
      items: orders.items.map(toAdminOrderListItemDto),
      meta: {
        page: orders.page,
        limit: CUSTOMER_ORDERS_LIMIT,
        total: orders.total,
        totalPages: orders.total === 0 ? 0 : Math.ceil(orders.total / CUSTOMER_ORDERS_LIMIT),
      },
    },
  };
}
