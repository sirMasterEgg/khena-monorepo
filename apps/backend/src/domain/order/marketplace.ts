import { BusinessRuleError } from "../shared/errors";

export const MAX_MARKETPLACE_ORDER_ID_LENGTH = 30;

const MARKETPLACE_PATTERN = /^[a-z0-9][a-z0-9 _-]{0,49}$/;

/** Nama marketplace selalu disimpan lowercase dan ter-trim ("Shopee " → "shopee"). */
export function normalizeMarketplaceName(raw: string): string {
  const name = raw.trim().toLowerCase();
  if (!MARKETPLACE_PATTERN.test(name)) throw new BusinessRuleError("invalid marketplace");
  return name;
}

/** Nomor pesanan dari marketplace dipakai langsung sebagai nomor invoice (maks 30 karakter). */
export function normalizeMarketplaceOrderId(raw: string): string {
  const id = raw.trim();
  if (id.length < 1) throw new BusinessRuleError("order id is required");
  if (id.length > MAX_MARKETPLACE_ORDER_ID_LENGTH) {
    throw new BusinessRuleError("order id is too long");
  }
  return id;
}

/**
 * Harga satuan = revenue / quantity. `revenue` adalah total baris yang tercatat di marketplace
 * (bukan harga varian), jadi harus habis dibagi quantity supaya harga satuan tetap rupiah bulat.
 */
export function marketplaceUnitPrice(sku: string, quantity: number, revenue: number): number {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new BusinessRuleError(`invalid quantity for ${sku}`);
  }
  if (!Number.isInteger(revenue) || revenue < 0) {
    throw new BusinessRuleError(`invalid revenue for ${sku}`);
  }
  if (revenue % quantity !== 0) {
    throw new BusinessRuleError(`revenue must be divisible by quantity for ${sku}`);
  }
  return revenue / quantity;
}
