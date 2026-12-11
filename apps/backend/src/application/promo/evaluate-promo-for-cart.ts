import type { PromoValidationResultDto } from "@khena/shared";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import { isVipLifetimeValue } from "../../domain/customer/customer";
import type { CustomerRepository } from "../../domain/customer/customer.repository";
import { normalizeDiscountCode } from "../../domain/discount/discount";
import type { DiscountRepository } from "../../domain/discount/discount.repository";
import type { NewsletterRepository } from "../../domain/inquiry/inquiry.repository";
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
  repos: {
    discounts: DiscountRepository;
    customers: CustomerRepository;
    newsletter: NewsletterRepository;
  },
  input: {
    code: string;
    lines: readonly PurchasableLine[];
    subtotal: number;
    customerId: string | null;
    /** Email pembeli, untuk sasaran newsletter. */
    email: string | null;
    now: Date;
    lock: boolean;
  },
): Promise<PromoResult> {
  const { discounts } = repos;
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
  // Data pembeli hanya dibaca untuk sasaran yang memerlukannya, bukan untuk setiap promo.
  const customer =
    discount?.appliesToType === "vip_customer" && input.customerId
      ? await repos.customers.findById(input.customerId)
      : null;
  const isNewsletterSubscriber =
    discount?.appliesToType === "newsletter_subscribers" && input.email
      ? await repos.newsletter.isSubscribed(input.email)
      : false;
  return evaluatePromo({
    discount,
    lines: toPromoLines(input.lines),
    subtotal: input.subtotal,
    customerId: input.customerId,
    isVipCustomer: customer !== null && isVipLifetimeValue(customer.lifetimeValue),
    isNewsletterSubscriber,
    collectionsByProduct,
    used,
    now: input.now,
  });
}

export interface ValidatePromoInput {
  code: string;
  items: { sku: string; quantity: number }[];
  userId: string | null;
  /** Email dari form checkout; hanya untuk sasaran newsletter. */
  email?: string;
}

/** POST /api/promo/validate. Tidak membuat customer: hanya memakai tautan user yang sudah ada. */
export class ValidatePromoUseCase implements UseCase<ValidatePromoInput, PromoValidationResultDto> {
  readonly name = "promo.promo.validate";
  constructor(
    private readonly deps: {
      variants: VariantRepository;
      discounts: DiscountRepository;
      customers: CustomerRepository;
      newsletter: NewsletterRepository;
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
    const result = await evaluatePromoForCart(this.deps, {
      code: input.code,
      lines,
      subtotal,
      customerId,
      email: input.email ?? null,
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
