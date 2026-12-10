import type {
  AdminOrderDetailDto,
  AdminOrderListItemDto,
  AdminOrderStatsDto,
  CheckoutItemInput,
  CreateManualOrderRequest,
  ListEnvelope,
  MarkOrderPackedRequest,
  OrderChannel,
  OrderInvoiceDto,
  OrderShippingLabelDto,
  OrderSort,
  OrderStatus,
  OrderStatusFilter,
  PaymentStatus,
  ShippingQuoteDto,
  UpdateOrderDetailsRequest,
  VariantSearchItemDto,
} from "@khena/shared";

export interface OrderListQuery {
  page: number;
  limit: number;
  channel?: OrderChannel;
  status?: OrderStatusFilter;
  paymentStatus?: PaymentStatus;
  search?: string;
  sort?: OrderSort;
  /** YYYY-MM-DD, inklusif. */
  dateFrom?: string;
  dateTo?: string;
}

export interface UpdateOrderStatusInput {
  status: OrderStatus;
  trackingNumber?: string;
  adminNote?: string;
}

export interface CsvFile {
  blob: Blob;
  filename: string;
}

export interface OrderRepository {
  list(query: OrderListQuery): Promise<ListEnvelope<AdminOrderListItemDto>>;
  stats(): Promise<AdminOrderStatsDto>;
  get(id: string): Promise<AdminOrderDetailDto>;
  updateStatus(id: string, input: UpdateOrderStatusInput): Promise<AdminOrderDetailDto>;
  updateDetails(id: string, body: UpdateOrderDetailsRequest): Promise<AdminOrderDetailDto>;
  markPacked(id: string, body: MarkOrderPackedRequest): Promise<AdminOrderDetailDto>;
  /** CSV order untuk `ids` terpilih (maks 50). */
  exportCsv(ids: string[]): Promise<CsvFile>;
  invoices(ids: string[]): Promise<OrderInvoiceDto[]>;
  shippingLabels(ids: string[]): Promise<OrderShippingLabelDto[]>;
  shippingCost(postalCode: string, items: CheckoutItemInput[]): Promise<ShippingQuoteDto>;
  searchVariants(search: string): Promise<VariantSearchItemDto[]>;
  createManual(body: CreateManualOrderRequest): Promise<AdminOrderDetailDto>;
}
