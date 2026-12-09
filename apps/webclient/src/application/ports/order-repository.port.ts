import type {
  CheckoutRequest,
  CheckoutResultDto,
  ListEnvelope,
  MyOrderDetailDto,
  MyOrderSummaryDto,
  ShippingQuoteDto,
  ShippingQuoteRequest,
  TrackOrderDto,
} from "@khena/shared";

export interface OrderRepository {
  quoteShipping(input: ShippingQuoteRequest): Promise<ShippingQuoteDto>;
  checkout(input: CheckoutRequest): Promise<CheckoutResultDto>;
  track(invoiceNumber: string, token: string): Promise<TrackOrderDto>;
  listMine(query: { page: number; limit: number }): Promise<ListEnvelope<MyOrderSummaryDto>>;
  getMine(invoiceNumber: string): Promise<MyOrderDetailDto>;
}
