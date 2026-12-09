import type { AppLogger } from "../../application/ports/logger.port";
import type {
  ShippingRate,
  ShippingRateProvider,
  ShippingRateRequest,
} from "../../application/ports/shipping-rate-provider.port";
import { ShippingProviderError } from "../../domain/shared/errors";
import type { AppConfig } from "../config/env";

const TIMEOUT_MS = 10_000;
const COURIERS = "jne,jnt,sicepat";

interface BiteshipPricing {
  price?: unknown;
  courier_code?: unknown;
  courier_service_code?: unknown;
}

/** Tarif termurah dari Biteship. `fetchFn` bisa diganti di test supaya tidak menyentuh jaringan. */
export class BiteshipShippingRateProvider implements ShippingRateProvider {
  constructor(
    private readonly config: AppConfig["shipping"],
    private readonly logger: AppLogger,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async cheapestRate(request: ShippingRateRequest): Promise<ShippingRate> {
    let response: Response;
    try {
      response = await this.fetchFn(`${this.config.biteshipBaseUrl}/v1/rates/couriers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // Biteship memakai API key apa adanya, tanpa awalan "Bearer".
          Authorization: this.config.biteshipApiKey,
        },
        body: JSON.stringify({
          origin_postal_code: Number(this.config.originPostalCode),
          destination_postal_code: Number(request.destinationPostalCode),
          couriers: COURIERS,
          items: request.items.map((item) => ({
            name: item.sku,
            value: item.unitPrice,
            weight: item.weightGrams,
            quantity: item.quantity,
          })),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.error(
        { type: "shipping", provider: "biteship", err: error },
        "biteship request failed",
      );
      throw new ShippingProviderError();
    }

    const data = (await response.json().catch(() => null)) as { pricing?: unknown } | null;
    if (!response.ok) {
      // Status dan body respons dicatat; API key tidak pernah dicatat.
      this.logger.error(
        { type: "shipping", provider: "biteship", status: response.status, response: data },
        "biteship rates request failed",
      );
      throw new ShippingProviderError();
    }

    const pricing = Array.isArray(data?.pricing) ? (data.pricing as BiteshipPricing[]) : [];
    const cheapest = pricing
      .filter(
        (rate): rate is { price: number; courier_code: string; courier_service_code: string } =>
          typeof rate.price === "number" &&
          typeof rate.courier_code === "string" &&
          typeof rate.courier_service_code === "string",
      )
      .sort((a, b) => a.price - b.price)[0];
    if (!cheapest) {
      this.logger.error(
        { type: "shipping", provider: "biteship" },
        "biteship returned no usable rates",
      );
      throw new ShippingProviderError("no shipping rate available for this destination");
    }
    return {
      price: cheapest.price,
      courierCode: cheapest.courier_code,
      courierService: cheapest.courier_service_code,
    };
  }
}
