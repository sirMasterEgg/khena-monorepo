import type {
  CheckoutRequest,
  CheckoutResultDto,
  ListEnvelope,
  MyOrderDetailDto,
  MyOrderSummaryDto,
  PromoValidateRequest,
  PromoValidationResultDto,
  ShippingQuoteDto,
  ShippingQuoteRequest,
  TrackOrderDto,
} from "@khena/shared";

export interface OrderRepository {
  quoteShipping(input: ShippingQuoteRequest, signal?: AbortSignal): Promise<ShippingQuoteDto>;
  validatePromo(
    input: PromoValidateRequest,
    signal?: AbortSignal,
  ): Promise<PromoValidationResultDto>;
  checkout(input: CheckoutRequest, captchaToken: string): Promise<CheckoutResultDto>;
  track(invoiceNumber: string, token: string): Promise<TrackOrderDto>;
  listMine(query: { page: number; limit: number }): Promise<ListEnvelope<MyOrderSummaryDto>>;
  getMine(invoiceNumber: string): Promise<MyOrderDetailDto>;
}
