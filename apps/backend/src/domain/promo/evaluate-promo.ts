import type { DiscountTarget, DiscountType } from "@khena/shared";
import { type Discount, resolveDiscountStatus } from "../discount/discount";
import { BusinessRuleError } from "../shared/errors";

/** Ambang subtotal sasaran "orders_over_10_million". */
export const ORDERS_OVER_THRESHOLD = 10_000_000;

export interface PromoLine {
  productId: string;
  categoryId: string;
  /** Harga varian yang dibayar. */
  unitPrice: number;
  quantity: number;
}

export interface PromoResult {
  discountId: string;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  appliesToType: DiscountTarget;
  eligibleSubtotal: number;
  /** 0 untuk free_shipping: nominalnya = ongkir, dihitung checkout setelah ongkir diketahui. */
  discountAmount: number;
  freeShipping: boolean;
}

export interface EvaluatePromoInput {
  /** null kalau kode tidak ditemukan. */
  discount: Discount | null;
  lines: readonly PromoLine[];
  subtotal: number;
  /** Customer yang tertaut ke user login (null untuk guest). */
  customerId: string | null;
  /** Lifetime value customer pembeli mencapai ambang VIP. */
  isVipCustomer: boolean;
  /** Email pembeli terdaftar di newsletter. */
  isNewsletterSubscriber: boolean;
  /** productId → id collection yang memuat produk itu (lewat varian). */
  collectionsByProduct: ReadonlyMap<string, readonly string[]>;
  /** Jumlah order non-cancelled yang sudah memakai kode ini. */
  used: number;
  now: Date;
}

const lineTotal = (line: PromoLine) => line.unitPrice * line.quantity;
const sum = (lines: readonly PromoLine[]) => lines.reduce((acc, line) => acc + lineTotal(line), 0);

/** Subtotal item yang eligible terhadap sasaran diskon. */
export function eligibleSubtotal(input: {
  appliesToType: DiscountTarget;
  appliesToId: string | null;
  lines: readonly PromoLine[];
  subtotal: number;
  customerId: string | null;
  isVipCustomer: boolean;
  isNewsletterSubscriber: boolean;
  collectionsByProduct: ReadonlyMap<string, readonly string[]>;
}): number {
  const { appliesToType, appliesToId, lines, subtotal } = input;
  switch (appliesToType) {
    case "all_products":
      return subtotal;
    case "product":
      return sum(lines.filter((l) => l.productId === appliesToId));
    case "category":
      return sum(lines.filter((l) => l.categoryId === appliesToId));
    case "collection":
      return sum(
        lines.filter((l) =>
          input.collectionsByProduct.get(l.productId)?.includes(appliesToId ?? ""),
        ),
      );
    case "customer":
      return input.customerId !== null && input.customerId === appliesToId ? subtotal : 0;
    case "orders_over_10_million":
      return subtotal >= ORDERS_OVER_THRESHOLD ? subtotal : 0;
    case "vip_customer":
      return input.isVipCustomer ? subtotal : 0;
    case "newsletter_subscribers":
      return input.isNewsletterSubscriber ? subtotal : 0;
    default:
      return 0;
  }
}

/**
 * Mesin promo satu-satunya: dipakai validasi publik dan checkout. Fungsi murni; use case yang
 * menyiapkan datanya (kode, usage, collection) dan mengunci baris diskon saat checkout.
 */
export function evaluatePromo(input: EvaluatePromoInput): PromoResult {
  const { discount } = input;
  if (!discount) throw new BusinessRuleError("promo code not found");

  const status = resolveDiscountStatus(discount, input.now);
  if (status === "inactive") throw new BusinessRuleError("promo code is not active");
  if (status === "scheduled") throw new BusinessRuleError("promo code is not yet valid");
  if (status === "expired") throw new BusinessRuleError("promo code has expired");

  if (discount.usageLimit !== null && input.used >= discount.usageLimit) {
    throw new BusinessRuleError("promo code usage limit reached");
  }

  const eligible = eligibleSubtotal({
    appliesToType: discount.appliesToType,
    appliesToId: discount.appliesToId,
    lines: input.lines,
    subtotal: input.subtotal,
    customerId: input.customerId,
    isVipCustomer: input.isVipCustomer,
    isNewsletterSubscriber: input.isNewsletterSubscriber,
    collectionsByProduct: input.collectionsByProduct,
  });
  if (eligible === 0) throw new BusinessRuleError("promo code is not applicable to this order");

  let discountAmount = 0;
  let freeShipping = false;
  if (discount.discountType === "percentage") {
    discountAmount = Math.floor((eligible * discount.discountValue) / 100);
  } else if (discount.discountType === "fixed_amount") {
    discountAmount = Math.min(discount.discountValue, eligible);
  } else {
    freeShipping = true;
  }

  return {
    discountId: discount.id,
    code: discount.code,
    discountType: discount.discountType,
    discountValue: discount.discountValue,
    appliesToType: discount.appliesToType,
    eligibleSubtotal: eligible,
    discountAmount,
    freeShipping,
  };
}
