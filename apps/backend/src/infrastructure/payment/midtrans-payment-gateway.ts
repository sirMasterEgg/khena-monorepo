import type { AppLogger } from "../../application/ports/logger.port";
import type {
  CreatedPayment,
  CreatePaymentRequest,
  PaymentGateway,
  PaymentNotificationSignature,
} from "../../application/ports/payment-gateway.port";
import { PaymentProviderError } from "../../domain/shared/errors";
import type { AppConfig } from "../config/env";
import { verifyMidtransSignature } from "./midtrans-signature";

const SANDBOX_BASE_URL = "https://app.sandbox.midtrans.com";
const PRODUCTION_BASE_URL = "https://app.midtrans.com";
const TIMEOUT_MS = 10_000;
const MAX_ITEM_NAME_LENGTH = 50;

interface SnapResponse {
  token?: unknown;
  redirect_url?: unknown;
}

/** Midtrans Snap. `fetchFn` bisa diganti di test supaya tidak menyentuh jaringan. */
export class MidtransPaymentGateway implements PaymentGateway {
  constructor(
    private readonly config: AppConfig["payment"],
    private readonly logger: AppLogger,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async createPayment(request: CreatePaymentRequest): Promise<CreatedPayment> {
    const baseUrl = this.config.midtransIsProduction ? PRODUCTION_BASE_URL : SANDBOX_BASE_URL;
    const body = {
      transaction_details: { order_id: request.invoiceNumber, gross_amount: request.grossAmount },
      // Midtrans membatasi nama item 50 karakter.
      item_details: request.items.map((item) => ({
        id: item.id,
        name: item.name.slice(0, MAX_ITEM_NAME_LENGTH),
        price: item.price,
        quantity: item.quantity,
      })),
      customer_details: {
        first_name: request.customer.name,
        email: request.customer.email,
        phone: request.customer.phone,
        shipping_address: {
          first_name: request.shippingAddress.name,
          phone: request.shippingAddress.phone,
          address: request.shippingAddress.address,
          city: request.shippingAddress.city,
          postal_code: request.shippingAddress.postalCode,
          country_code: "IDN",
        },
      },
      expiry: { unit: "hours", duration: request.expiryHours },
      callbacks: { finish: this.config.finishRedirectUrl },
    };

    let response: Response;
    try {
      response = await this.fetchFn(`${baseUrl}/snap/v1/transactions`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Basic ${Buffer.from(`${this.config.midtransServerKey}:`).toString("base64")}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.error(
        { type: "payment", provider: "midtrans", err: error },
        "midtrans request failed",
      );
      throw new PaymentProviderError();
    }

    const data = (await response.json().catch(() => null)) as SnapResponse | null;
    if (!response.ok || typeof data?.token !== "string" || typeof data.redirect_url !== "string") {
      // Hanya status (dan body respons Midtrans); server key tidak pernah dicatat.
      this.logger.error(
        { type: "payment", provider: "midtrans", status: response.status, response: data },
        "midtrans snap transaction failed",
      );
      throw new PaymentProviderError();
    }
    return { token: data.token, redirectUrl: data.redirect_url };
  }

  verifySignature(input: PaymentNotificationSignature): boolean {
    return verifyMidtransSignature(input, this.config.midtransServerKey);
  }
}
