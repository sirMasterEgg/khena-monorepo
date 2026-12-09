export interface ShippingRateRequest {
  destinationPostalCode: string;
  items: { sku: string; unitPrice: number; weightGrams: number; quantity: number }[];
}

export interface ShippingRate {
  price: number;
  courierCode: string;
  courierService: string;
}

export interface ShippingRateProvider {
  /** Tarif TERMURAH. Gagal / tidak ada tarif → ShippingProviderError. */
  cheapestRate(request: ShippingRateRequest): Promise<ShippingRate>;
}
