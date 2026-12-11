import { describe, expect, it } from "bun:test";
import type { Discount } from "../discount/discount";
import { BusinessRuleError } from "../shared/errors";
import { evaluatePromo, type PromoLine } from "./evaluate-promo";

const now = new Date("2026-12-10T00:00:00.000Z");

function discount(over: Partial<Discount> = {}): Discount {
  return {
    id: "d-1",
    code: "HEMAT",
    startDate: new Date("2026-12-01T00:00:00.000Z"),
    endDate: new Date("2026-12-31T00:00:00.000Z"),
    usageLimit: null,
    status: "active",
    discountType: "percentage",
    discountValue: 10,
    appliesToType: "all_products",
    appliesToId: null,
    createdAt: now,
    createdBy: "system",
    updatedAt: now,
    updatedBy: "system",
    ...over,
  };
}

const lines: PromoLine[] = [
  { productId: "p-1", categoryId: "c-1", unitPrice: 500_000, quantity: 2 },
  { productId: "p-2", categoryId: "c-2", unitPrice: 300_000, quantity: 1 },
];
const subtotal = 1_300_000;

function run(
  over: Partial<Discount> = {},
  extra: Partial<Parameters<typeof evaluatePromo>[0]> = {},
) {
  return evaluatePromo({
    discount: discount(over),
    lines,
    subtotal,
    customerId: null,
    isVipCustomer: false,
    isNewsletterSubscriber: false,
    collectionsByProduct: new Map(),
    used: 0,
    now,
    ...extra,
  });
}

function messageOf(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(BusinessRuleError);
    return (error as Error).message;
  }
  return "tidak melempar";
}

describe("evaluatePromo: validasi", () => {
  it("kode tidak ada", () => {
    expect(messageOf(() => run({}, { discount: null }))).toBe("promo code not found");
  });

  it("inactive, scheduled, expired", () => {
    expect(messageOf(() => run({ status: "inactive" }))).toBe("promo code is not active");
    expect(messageOf(() => run({ startDate: new Date("2026-12-11T00:00:00.000Z") }))).toBe(
      "promo code is not yet valid",
    );
    expect(messageOf(() => run({ endDate: new Date("2026-12-09T00:00:00.000Z") }))).toBe(
      "promo code has expired",
    );
  });

  it("batas pemakaian habis hanya kalau used >= limit", () => {
    expect(messageOf(() => run({ usageLimit: 5 }, { used: 5 }))).toBe(
      "promo code usage limit reached",
    );
    expect(run({ usageLimit: 5 }, { used: 4 }).discountAmount).toBe(130_000);
  });

  it("subtotal eligible 0 → not applicable", () => {
    expect(messageOf(() => run({ appliesToType: "product", appliesToId: "p-x" }))).toBe(
      "promo code is not applicable to this order",
    );
  });
});

describe("evaluatePromo: nominal", () => {
  it("percentage dibulatkan ke bawah", () => {
    const r = run({ discountValue: 15 });
    expect(r).toMatchObject({
      eligibleSubtotal: 1_300_000,
      discountAmount: 195_000,
      freeShipping: false,
    });
    const odd = evaluatePromo({
      isVipCustomer: false,
      isNewsletterSubscriber: false,
      discount: discount({ discountValue: 33 }),
      lines: [{ productId: "p", categoryId: "c", unitPrice: 1001, quantity: 1 }],
      subtotal: 1001,
      customerId: null,
      collectionsByProduct: new Map(),
      used: 0,
      now,
    });
    expect(odd.discountAmount).toBe(330);
  });

  it("fixed_amount dibatasi subtotal eligible", () => {
    expect(run({ discountType: "fixed_amount", discountValue: 50_000 }).discountAmount).toBe(
      50_000,
    );
    expect(
      run({
        discountType: "fixed_amount",
        discountValue: 5_000_000,
        appliesToType: "product",
        appliesToId: "p-2",
      }),
    ).toMatchObject({ eligibleSubtotal: 300_000, discountAmount: 300_000 });
  });

  it("free_shipping menandai freeShipping dengan nominal 0", () => {
    expect(run({ discountType: "free_shipping", discountValue: 0 })).toMatchObject({
      freeShipping: true,
      discountAmount: 0,
    });
  });
});

describe("evaluatePromo: sasaran", () => {
  it("product dan category hanya menghitung baris yang cocok", () => {
    expect(run({ appliesToType: "product", appliesToId: "p-1" }).eligibleSubtotal).toBe(1_000_000);
    expect(run({ appliesToType: "category", appliesToId: "c-2" }).eligibleSubtotal).toBe(300_000);
  });

  it("collection lewat peta produk → collection", () => {
    const collectionsByProduct = new Map([["p-2", ["col-1"]]]);
    expect(
      run({ appliesToType: "collection", appliesToId: "col-1" }, { collectionsByProduct })
        .eligibleSubtotal,
    ).toBe(300_000);
    expect(
      messageOf(() =>
        run({ appliesToType: "collection", appliesToId: "col-9" }, { collectionsByProduct }),
      ),
    ).toBe("promo code is not applicable to this order");
  });

  it("customer hanya berlaku untuk customer yang dituju", () => {
    const target = { appliesToType: "customer", appliesToId: "cust-1" } as const;
    expect(run(target, { customerId: "cust-1" }).eligibleSubtotal).toBe(subtotal);
    expect(messageOf(() => run(target, { customerId: "cust-2" }))).toBe(
      "promo code is not applicable to this order",
    );
    expect(messageOf(() => run(target, { customerId: null }))).toBe(
      "promo code is not applicable to this order",
    );
  });

  it("orders_over_10_million: batas inklusif", () => {
    const target = { appliesToType: "orders_over_10_million" } as const;
    expect(messageOf(() => run(target))).toBe("promo code is not applicable to this order");
    expect(
      run(target, {
        subtotal: 10_000_000,
        lines: [{ productId: "p", categoryId: "c", unitPrice: 10_000_000, quantity: 1 }],
      }).eligibleSubtotal,
    ).toBe(10_000_000);
  });

  it("vip_customer hanya untuk pembeli VIP, seluruh subtotal", () => {
    const target = { appliesToType: "vip_customer" } as const;
    expect(run(target, { isVipCustomer: true }).eligibleSubtotal).toBe(subtotal);
    // Status newsletter tidak membuka sasaran VIP.
    expect(messageOf(() => run(target, { isNewsletterSubscriber: true }))).toBe(
      "promo code is not applicable to this order",
    );
  });

  it("newsletter_subscribers hanya untuk email terdaftar, seluruh subtotal", () => {
    const target = { appliesToType: "newsletter_subscribers" } as const;
    expect(run(target, { isNewsletterSubscriber: true }).eligibleSubtotal).toBe(subtotal);
    expect(messageOf(() => run(target, { isVipCustomer: true }))).toBe(
      "promo code is not applicable to this order",
    );
  });

  it("vip dan newsletter: nilai percentage, fixed, dan free_shipping dihitung dari eligible", () => {
    for (const [appliesToType, extra] of [
      ["vip_customer", { isVipCustomer: true }],
      ["newsletter_subscribers", { isNewsletterSubscriber: true }],
    ] as const) {
      expect(run({ appliesToType }, extra).discountAmount).toBe(130_000);
      expect(
        run({ appliesToType, discountType: "fixed_amount", discountValue: 2_000_000 }, extra)
          .discountAmount,
      ).toBe(subtotal);
      expect(
        run({ appliesToType, discountType: "free_shipping", discountValue: 0 }, extra),
      ).toMatchObject({ freeShipping: true, discountAmount: 0 });
    }
  });
});
