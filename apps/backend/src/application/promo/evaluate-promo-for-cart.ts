import type { PromoValidationResultDto } from "@khena/shared";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import type { CustomerRepository } from "../../domain/customer/customer.repository";
import { normalizeDiscountCode } from "../../domain/discount/discount";
import type { DiscountRepository } from "../../domain/discount/discount.repository";
import { assertCheckoutItems } from "../../domain/order/order";
import { evaluatePromo, type PromoLine, type PromoResult } from "../../domain/promo/evaluate-promo";
import { loadPurchasableLines, type PurchasableLine } from "../order/load-purchasable-lines";
import type { Clock } from "../ports/clock.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export function toPromoLines(lines: readonly PurchasableLine[]): PromoLine[] {
  return lines.map((l) => ({
    productId: l.productId,
    categoryId: l.categoryId,
    unitPrice: l.unitPrice,
    quantity: l.quantity,
  }));
}

/**
 * Menyiapkan data lalu memanggil mesin promo murni. Satu-satunya jalur evaluasi promo: dipakai
 * `promo.promo.validate` (tanpa kunci) dan checkout (`lock: true` di dalam transaksi, supaya dua
 * checkout paralel tidak sama-sama lolos batas pemakaian).
 */
export async function evaluatePromoForCart(
  discounts: DiscountRepository,
  input: {
    code: string;
    lines: readonly PurchasableLine[];
    subtotal: number;
    customerId: string | null;
    now: Date;
    lock: boolean;
  },
): Promise<PromoResult> {
  const code = normalizeDiscountCode(input.code);
  const discount = input.lock
    ? await discounts.findByCodeForUpdate(code)
    : await discounts.findByCode(code);
  const collectionsByProduct =
    discount?.appliesToType === "collection"
      ? await discounts.collectionIdsByProductIds([...new Set(input.lines.map((l) => l.productId))])
      : new Map<string, string[]>();
  const used =
    discount && discount.usageLimit !== null ? await discounts.countUsage(discount.id) : 0;
  return evaluatePromo({
    discount,
    lines: toPromoLines(input.lines),
    subtotal: input.subtotal,
    customerId: input.customerId,
    collectionsByProduct,
    used,
    now: input.now,
  });
}

export interface ValidatePromoInput {
  code: string;
  items: { sku: string; quantity: number }[];
  userId: string | null;
}

/** POST /api/promo/validate. Tidak membuat customer: hanya memakai tautan user yang sudah ada. */
export class ValidatePromoUseCase implements UseCase<ValidatePromoInput, PromoValidationResultDto> {
  readonly name = "promo.promo.validate";
  constructor(
    private readonly deps: {
      variants: VariantRepository;
      discounts: DiscountRepository;
      customers: CustomerRepository;
      clock: Clock;
    },
  ) {}

  async execute(input: ValidatePromoInput, _ctx: ActionContext): Promise<PromoValidationResultDto> {
    assertCheckoutItems(input.items);
    const lines = await loadPurchasableLines(this.deps.variants, input.items);
    const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
    const customerId = input.userId
      ? ((await this.deps.customers.findByUserId(input.userId))?.id ?? null)
      : null;
    const result = await evaluatePromoForCart(this.deps.discounts, {
      code: input.code,
      lines,
      subtotal,
      customerId,
      now: this.deps.clock.now(),
      lock: false,
    });
    return {
      code: result.code,
      discountType: result.discountType,
      discountValue: result.discountValue,
      subtotal,
      eligibleSubtotal: result.eligibleSubtotal,
      discountAmount: result.discountAmount,
      freeShipping: result.freeShipping,
    };
  }
}
