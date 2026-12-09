import type { ShippingQuoteDto, ShippingQuoteRequest } from "@khena/shared";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import { assertCheckoutItems, normalizePostalCode } from "../../domain/order/order";
import type { ShippingRateProvider } from "../ports/shipping-rate-provider.port";
import type { UseCase } from "../shared/use-case";
import { loadPurchasableLines } from "./load-purchasable-lines";

/** Quote ongkir. Stok sengaja TIDAK diperiksa (baru relevan saat checkout). */
export class CalculateShippingUseCase implements UseCase<ShippingQuoteRequest, ShippingQuoteDto> {
  readonly name = "order.shipping.quote";

  constructor(
    private readonly deps: { variants: VariantRepository; shipping: ShippingRateProvider },
  ) {}

  async execute(input: ShippingQuoteRequest): Promise<ShippingQuoteDto> {
    const postalCode = normalizePostalCode(input.postalCode);
    assertCheckoutItems(input.items);
    const lines = await loadPurchasableLines(this.deps.variants, input.items);
    const rate = await this.deps.shipping.cheapestRate({
      destinationPostalCode: postalCode,
      items: lines.map((line) => ({
        sku: line.sku,
        unitPrice: line.unitPrice,
        weightGrams: line.weightGrams,
        quantity: line.quantity,
      })),
    });
    return {
      shippingCost: rate.price,
      courierCode: rate.courierCode,
      courierService: rate.courierService,
    };
  }
}
