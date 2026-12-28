import type {
  CheckoutRequest,
  CheckoutResultDto,
  MyOrderDetailDto,
  MyOrderSummaryDto,
  PromoValidateRequest,
  PromoValidationResultDto,
  ShippingQuoteDto,
  ShippingQuoteRequest,
  TrackOrderDto,
} from "@khena/shared";
import type { OrderRepository } from "../../application/ports/order-repository.port";
import type { HttpClient } from "../http/http-client";

export class HttpOrderRepository implements OrderRepository {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  quoteShipping(input: ShippingQuoteRequest, signal?: AbortSignal) {
    return this.http.sendData<ShippingQuoteDto>("POST", "/checkout/shipping-cost", input, {
      signal,
    });
  }
  validatePromo(input: PromoValidateRequest, signal?: AbortSignal) {
    return this.http.sendData<PromoValidationResultDto>("POST", "/promo/validate", input, {
      signal,
    });
  }
  checkout(input: CheckoutRequest, captchaToken: string) {
    return this.http.sendData<CheckoutResultDto>("POST", "/checkout", input, { captchaToken });
  }
  track(invoiceNumber: string, token: string) {
    return this.http.getData<TrackOrderDto>(`/orders/track/${encodeURIComponent(invoiceNumber)}`, {
      token,
    });
  }
  listMine(query: { page: number; limit: number }) {
    return this.http.getList<MyOrderSummaryDto>("/me/orders", query);
  }
  getMine(invoiceNumber: string) {
    return this.http.getData<MyOrderDetailDto>(`/me/orders/${encodeURIComponent(invoiceNumber)}`);
  }
}
