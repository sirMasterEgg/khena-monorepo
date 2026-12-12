import { afterAll, describe, expect, it } from "bun:test";
import { InMemoryLogger } from "../../../../tests/fakes/in-memory-logger";
import { InMemoryMailer } from "../../../../tests/fakes/in-memory-mailer";
import { createIntegrationContext, unique } from "../../../../tests/helpers/int-context";
import { createProductFixture } from "../../../../tests/helpers/int-fixtures";
import { rejectionOf } from "../../../../tests/helpers/rejection";
import {
  CreateDiscountUseCase,
  GetDiscountUseCase,
  ListDiscountsUseCase,
} from "../../../application/discount/discount-use-cases";
import { CheckoutUseCase } from "../../../application/order/checkout.use-case";
import { BusinessRuleError } from "../../../domain/shared/errors";
import { FakePaymentGateway } from "../../payment/fake-payment-gateway";
import { CryptoSecureTokens } from "../../security/crypto-secure-tokens";
import { FakeShippingRateProvider } from "../../shipping/fake-shipping-rate-provider";
import { SystemClock } from "../../system/system-clock";
import { UuidV7IdGenerator } from "../../system/uuid-v7-id-generator";
import { collectionItems, collections } from "../schema";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());
const ids = new UuidV7IdGenerator();
const clock = new SystemClock();
const action = { actor: ctx.actor, requestId: "int-test" };
const create = new CreateDiscountUseCase({ discounts: ctx.repos.discounts, ids, clock });
const get = new GetDiscountUseCase({ discounts: ctx.repos.discounts, clock });
const list = new ListDiscountsUseCase({ discounts: ctx.repos.discounts, clock });

const checkout = new CheckoutUseCase({
  variants: ctx.repos.variants,
  stock: ctx.repos.stock,
  customers: ctx.repos.customers,
  discounts: ctx.repos.discounts,
  newsletter: ctx.repos.newsletter,
  shipping: new FakeShippingRateProvider(),
  payments: new FakePaymentGateway({
    serverKey: "test-server-key",
    finishRedirectUrl: "http://localhost:3100/checkout/selesai",
  }),
  tokens: new CryptoSecureTokens(),
  clock,
  ids,
  uow: ctx.uow,
  logger: new InMemoryLogger(),
  paymentProvider: "fake",
  mailer: new InMemoryMailer(),
  storefrontUrl: "http://localhost:3100",
});
const buyer = {
  name: "Budi",
  email: "budi@example.com",
  phone: "081234567890",
  address: "Jl. Mawar 1",
  city: "Bandung",
  province: "Jawa Barat",
  postalCode: "40115",
  userId: null,
};
const guest = { actor: { kind: "guest" as const, email: "budi@example.com" }, requestId: "int" };

const input = (code: string, over: object = {}) => ({
  code,
  discountType: "percentage" as const,
  discountValue: 10,
  appliesToType: "all_products" as const,
  startDate: new Date(Date.now() - 86_400_000).toISOString(),
  endDate: new Date(Date.now() + 86_400_000).toISOString(),
  status: "active" as const,
  ...over,
});

async function stocked(price = 100_000, stock = 10) {
  const fixture = await createProductFixture(ctx, { variants: [{ price }] });
  const [variant] = fixture.variants;
  if (!variant) throw new Error("fixture");
  await ctx.repos.stock.append(
    [
      {
        id: Bun.randomUUIDv7(),
        variantId: variant.id,
        quantity: stock,
        reason: "initial",
        referenceId: null,
        note: null,
      },
    ],
    ctx.actor,
  );
  return { ...fixture, variant };
}

describe("diskon (DB)", () => {
  it("kode unik per baris aktif; bekas soft delete boleh dipakai ulang", async () => {
    const code = `U${unique()}`.toUpperCase();
    const first = await create.execute(input(code), action);
    expect(
      (await rejectionOf(create.execute(input(code.toLowerCase()), action))).message,
    ).toContain("discount code already exists");
    await ctx.repos.discounts.softDelete(first.id, ctx.actor);
    expect((await create.execute(input(code), action)).code).toBe(code);
  });

  it("list memfilter status turunan, dan sasaran entitas memuat targetName", async () => {
    const { product } = await stocked();
    const tag = `L${unique()}`.toUpperCase();
    await create.execute(input(`${tag}A`), action);
    await create.execute(input(`${tag}B`, { status: "inactive" }), action);
    await create.execute(
      input(`${tag}C`, {
        startDate: new Date(Date.now() + 86_400_000).toISOString(),
        endDate: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      }),
      action,
    );
    const byStatus = async (status: "active" | "inactive" | "scheduled" | "expired") =>
      (await list.execute({ page: 1, limit: 50, search: tag, status })).items.map((d) => d.code);
    expect(await byStatus("active")).toEqual([`${tag}A`]);
    expect(await byStatus("inactive")).toEqual([`${tag}B`]);
    expect(await byStatus("scheduled")).toEqual([`${tag}C`]);
    expect(await byStatus("expired")).toEqual([]);

    const targeted = await create.execute(
      input(`${tag}P`, { appliesToType: "product", appliesToId: product.id }),
      action,
    );
    expect(targeted.targetName).toBe(product.name);
  });

  it("collection: eligible lewat varian produk di collection (query DB)", async () => {
    const { product, variant } = await stocked();
    const collectionId = Bun.randomUUIDv7();
    const audit = { createdBy: "system", updatedBy: "system" };
    await ctx.db.insert(collections).values({
      id: collectionId,
      name: `Koleksi ${unique()}`,
      slug: `koleksi-${unique()}`,
      status: "published",
      ...audit,
    });
    await ctx.db.insert(collectionItems).values({
      id: Bun.randomUUIDv7(),
      collectionId,
      variantId: variant.id,
      sortOrder: 0,
      ...audit,
    });
    const map = await ctx.repos.discounts.collectionIdsByProductIds([product.id]);
    expect(map.get(product.id)).toEqual([collectionId]);
  });

  it("checkout: total tersimpan = subtotal - potongan + ongkir dan used bertambah", async () => {
    const { variant } = await stocked(100_000, 5);
    const code = `C${unique()}`.toUpperCase();
    const discount = await create.execute(input(code), action);
    const result = await checkout.execute(
      { ...buyer, promoCode: code.toLowerCase(), items: [{ sku: variant.sku, quantity: 2 }] },
      guest,
    );
    // 2 × 1000 g = 2 kg → ongkir fake 15.000 + 2 × 2.000 = 19.000
    expect(result).toMatchObject({
      subtotal: 200_000,
      discountAmount: 20_000,
      shippingAmount: 19_000,
      total: 199_000,
    });
    const order = await ctx.repos.orders.findByInvoice(result.invoiceNumber);
    expect(order).toMatchObject({
      discountId: discount.id,
      discountCode: code,
      discountAmount: 20_000,
      total: 199_000,
    });
    expect((await get.execute({ id: discount.id })).used).toBe(1);
  });

  it("list: used menghitung order yang memakai kode itu", async () => {
    const { variant } = await stocked(100_000, 5);
    const code = `N${unique()}`.toUpperCase();
    await create.execute(input(code), action);
    await checkout.execute(
      { ...buyer, promoCode: code, items: [{ sku: variant.sku, quantity: 1 }] },
      guest,
    );
    const listed = await list.execute({ page: 1, limit: 10, search: code });
    expect(listed.items.map((d) => d.used)).toEqual([1]);
  });

  it("limit 1 dengan dua checkout bersamaan: tepat satu sukses, satu 'usage limit reached'", async () => {
    const { variant } = await stocked(100_000, 10);
    const code = `R${unique()}`.toUpperCase();
    const discount = await create.execute(input(code, { usageLimit: 1 }), action);
    const run = () =>
      checkout.execute(
        { ...buyer, promoCode: code, items: [{ sku: variant.sku, quantity: 1 }] },
        guest,
      );
    const results = await Promise.allSettled([run(), run()]);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const reason: unknown = rejected[0]?.reason;
    expect(reason).toBeInstanceOf(BusinessRuleError);
    expect(reason instanceof Error ? reason.message : "").toBe("promo code usage limit reached");
    expect((await get.execute({ id: discount.id })).used).toBe(1);
  });
});
