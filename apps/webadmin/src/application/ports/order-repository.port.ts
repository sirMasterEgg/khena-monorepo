import type {
  AdminOrderDetailDto,
  AdminOrderListItemDto,
  ListEnvelope,
  OrderStatus,
  PaymentStatus,
} from "@khena/shared";

export interface OrderListQuery {
  page: number;
  limit: number;
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  search?: string;
  /** YYYY-MM-DD, inklusif. */
  dateFrom?: string;
  dateTo?: string;
}

export interface UpdateOrderStatusInput {
  status: OrderStatus;
  trackingNumber?: string;
  adminNote?: string;
}

export interface OrderRepository {
  list(query: OrderListQuery): Promise<ListEnvelope<AdminOrderListItemDto>>;
  get(id: string): Promise<AdminOrderDetailDto>;
  updateStatus(id: string, input: UpdateOrderStatusInput): Promise<AdminOrderDetailDto>;
}
