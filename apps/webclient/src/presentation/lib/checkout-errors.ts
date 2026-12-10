import { isAppError } from "@/application/shared/app-error";
import type { CartItem } from "@/presentation/providers/cart-provider";

/** Prefix pesan stok kurang dari backend, mis. `insufficient stock for SOFA-JATI-BRN`. */
const INSUFFICIENT_STOCK_PREFIX = "insufficient stock for ";

const GENERIC_MESSAGE = "Something went wrong. Please try again.";
const CHECK_DETAILS_MESSAGE = "Please check your details and try again.";
const REVIEW_BAG_MESSAGE = "There's a problem with your bag. Please review it and try again.";

/** Teks yang ditampilkan per `message` backend (huruf kecil, Inggris; 00 §4.2). */
const KNOWN_MESSAGES: Record<string, string> = {
  "promo code not found": "This promo code doesn't exist.",
  "promo code is not active": "This promo code is no longer active.",
  "promo code is not yet valid": "This promo code isn't valid yet.",
  "promo code has expired": "This promo code has expired.",
  "promo code usage limit reached": "This promo code has reached its usage limit.",
  "promo code is not applicable to this order":
    "This promo code can't be applied to the items in your bag.",
  "product variant not found":
    "Some items in your bag are no longer available. Please review your bag.",
  "duplicate product in items": REVIEW_BAG_MESSAGE,
  "items must not be empty": REVIEW_BAG_MESSAGE,
};

/** Cari nama tampilan item dari SKU varian: dipakai untuk pesan stok kurang. */
function describeItem(sku: string, items: CartItem[]): string {
  const item = items.find((cartItem) => cartItem.variantSku === sku);
  if (!item) return sku;
  return item.colorName ? `${item.name} (${item.colorName})` : item.name;
}

/**
 * Error backend → teks ramah untuk pembeli. Keputusan memakai `code` (kelas masalah) dan `message`
 * (rincian) dari envelope; teks yang tampil sama dengan website lama.
 */
export function toCheckoutErrorMessage(error: unknown, items: CartItem[]): string {
  if (!isAppError(error)) return GENERIC_MESSAGE;

  switch (error.code) {
    case "VALIDATION_ERROR":
      return CHECK_DETAILS_MESSAGE;
    case "SHIPPING_ERROR":
      return "We couldn't calculate shipping to this address. Please check it or try again later.";
    case "PAYMENT_ERROR":
      return "We couldn't start the payment. Please try again.";
    case "BAD_REQUEST":
    case "NOT_FOUND":
    case "CONFLICT": {
      if (error.message.startsWith(INSUFFICIENT_STOCK_PREFIX)) {
        const skus = error.message
          .slice(INSUFFICIENT_STOCK_PREFIX.length)
          .split(",")
          .map((sku) => sku.trim())
          .filter(Boolean);
        const names = skus.map((sku) => describeItem(sku, items));
        return `Some items are no longer available in the requested quantity: ${names.join(", ")}.`;
      }
      return KNOWN_MESSAGES[error.message] ?? GENERIC_MESSAGE;
    }
    default:
      return GENERIC_MESSAGE;
  }
}

/** Pesan promo (envelope `BAD_REQUEST`) selalu diawali "promo code": dipakai untuk keputusan reset promo. */
export function isPromoError(error: unknown): boolean {
  return isAppError(error) && error.message.startsWith("promo code");
}
