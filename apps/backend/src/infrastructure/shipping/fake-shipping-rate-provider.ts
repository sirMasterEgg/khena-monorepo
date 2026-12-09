import type {
  ShippingRate,
  ShippingRateProvider,
  ShippingRateRequest,
} from "../../application/ports/shipping-rate-provider.port";
import { ShippingProviderError } from "../../domain/shared/errors";

/** Kode pos yang selalu gagal, untuk menguji jalur "tidak ada tarif" (e2e/manual). */
export const FAKE_SHIPPING_FAILURE_POSTAL_CODE = "99999";

/** Pengganti Biteship untuk development/test. Tarif deterministik dari total berat. */
export class FakeShippingRateProvider implements ShippingRateProvider {
  async cheapestRate(request: ShippingRateRequest): Promise<ShippingRate> {
    if (request.destinationPostalCode === FAKE_SHIPPING_FAILURE_POSTAL_CODE) {
      throw new ShippingProviderError("no shipping rate available for this destination");
    }
    const totalWeightGrams = request.items.reduce(
      (sum, item) => sum + item.weightGrams * item.quantity,
      0,
    );
    return {
      price: 15_000 + Math.ceil(totalWeightGrams / 1000) * 2000,
      courierCode: "fake",
      courierService: "reg",
    };
  }
}
