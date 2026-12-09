import type {
  OrderListQuery,
  OrderRepository,
  UpdateOrderStatusInput,
} from "../ports/order-repository.port";

export const listOrders = (repo: OrderRepository, query: OrderListQuery) =>
  repo.list({ ...query, search: query.search?.trim() || undefined });

export const getOrder = (repo: OrderRepository, id: string) => repo.get(id);

export const updateOrderStatus = (
  repo: OrderRepository,
  id: string,
  input: UpdateOrderStatusInput,
) =>
  repo.updateStatus(id, {
    status: input.status,
    trackingNumber: input.trackingNumber?.trim() || undefined,
    adminNote: input.adminNote?.trim() || undefined,
  });
