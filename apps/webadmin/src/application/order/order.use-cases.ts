import type {
  AdminOrderDetailDto,
  CheckoutItemInput,
  CreateManualOrderRequest,
  MarkOrderPackedRequest,
  UpdateOrderDetailsRequest,
} from "@khena/shared";
import type {
  OrderListQuery,
  OrderRepository,
  UpdateOrderStatusInput,
} from "../ports/order-repository.port";

/** Batas server untuk endpoint berbasis `ids` (bulk, invoice, shipping-label). */
export const MAX_ORDER_IDS = 50;

export const listOrders = (repo: OrderRepository, query: OrderListQuery) =>
  repo.list({ ...query, search: query.search?.trim() || undefined });

export const getOrderStats = (repo: OrderRepository) => repo.stats();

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

export const updateOrderDetails = (
  repo: OrderRepository,
  id: string,
  body: UpdateOrderDetailsRequest,
) => repo.updateDetails(id, body);

export const markOrderPacked = (
  repo: OrderRepository,
  id: string,
  body: MarkOrderPackedRequest,
): Promise<AdminOrderDetailDto> => repo.markPacked(id, body);

export const exportOrdersCsv = (repo: OrderRepository, ids: string[]) =>
  repo.exportCsv(ids.slice(0, MAX_ORDER_IDS));

export const getOrderInvoices = (repo: OrderRepository, ids: string[]) =>
  repo.invoices(ids.slice(0, MAX_ORDER_IDS));

export const getOrderShippingLabels = (repo: OrderRepository, ids: string[]) =>
  repo.shippingLabels(ids.slice(0, MAX_ORDER_IDS));

export const getShippingCost = (
  repo: OrderRepository,
  postalCode: string,
  items: CheckoutItemInput[],
) => repo.shippingCost(postalCode.trim(), items);

export const searchOrderVariants = (repo: OrderRepository, search: string) =>
  repo.searchVariants(search.trim());

export const createManualOrder = (repo: OrderRepository, body: CreateManualOrderRequest) =>
  repo.createManual(body);
