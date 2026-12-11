import { afterAll, describe, expect, it } from "bun:test";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import { InMemoryMailer } from "../../../tests/fakes/in-memory-mailer";
import { createIntegrationContext } from "../../../tests/helpers/int-context";
import { createProductFixture } from "../../../tests/helpers/int-fixtures";
import { BusinessRuleError } from "../../domain/shared/errors";
import { FakePaymentGateway } from "../../infrastructure/payment/fake-payment-gateway";
import { computeMidtransSignature } from "../../infrastructure/payment/midtrans-signature";
import { CryptoSecureTokens } from "../../infrastructure/security/crypto-secure-tokens";
import { FakeShippingRateProvider } from "../../infrastructure/shipping/fake-shipping-rate-provider";
import { SystemClock } from "../../infrastructure/system/system-clock";
import { UuidV7IdGenerator } from "../../infrastructure/system/uuid-v7-id-generator";
import { CheckoutUseCase } from "./checkout.use-case";
import { HandlePaymentNotificationUseCase } from "./handle-payment-notification.use-case";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

const payments = new FakePaymentGateway({
  serverKey: "test-server-key",
  finishRedirectUrl: "http://localhost:3100/checkout/selesai",
});
const logger = new InMemoryLogger();
const ids = new UuidV7IdGenerator();
const clock = new SystemClock();

const checkout = new CheckoutUseCase({
  variants: ctx.repos.variants,
  stock: ctx.repos.stock,
  customers: ctx.repos.customers,
  discounts: ctx.repos.discounts,
  newsletter: ctx.repos.newsletter,
  shipping: new FakeShippingRateProvider(),
  payments,
  tokens: new CryptoSecureTokens(),
  clock,
  ids,
  uow: ctx.uow,
  logger,
  paymentProvider: "fake",
  mailer: new InMemoryMailer(),
  storefrontUrl: "http://localhost:3100",
});
const notify = new HandlePaymentNotificationUseCase({ payments, clock, ids, uow: ctx.uow, logger });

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
const guest = {
  actor: { kind: "guest" as const, email: "budi@example.com" },
  requestId: "int-test",
};

async function fixtureWithStock(stock: number) {
  const fixture = await createProductFixture(ctx, { variants: [{ price: 100_000 }] });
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

const balance = async (variantId: string) =>
  (await ctx.repos.stock.balances([variantId])).get(variantId) ?? 0;

describe("CheckoutUseCase (DB)", () => {
  it("dua checkout paralel untuk varian stok 1 → tepat satu sukses, satu insufficient stock, stok akhir 0", async () => {
    const { variant } = await fixtureWithStock(1);
    const sku = variant.sku;
    const results = await Promise.allSettled([
      checkout.execute({ ...buyer, items: [{ sku, quantity: 1 }] }, guest),
      checkout.execute({ ...buyer, items: [{ sku, quantity: 1 }] }, guest),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toBeInstanceOf(BusinessRuleError);
    expect((rejected[0]?.reason as Error | undefined)?.message).toBe(
      `insufficient stock for ${sku}`,
    );
    expect(await balance(variant.id)).toBe(0);
  });

  it("checkout menyimpan order, item snapshot, dan ledger; invoice unik", async () => {
    const { variant } = await fixtureWithStock(5);
    const first = await checkout.execute(
      { ...buyer, items: [{ sku: variant.sku, quantity: 2 }] },
      guest,
    );
    const second = await checkout.execute(
      { ...buyer, items: [{ sku: variant.sku, quantity: 1 }] },
      guest,
    );
    expect(first.invoiceNumber).not.toBe(second.invoiceNumber);
    expect(first.invoiceNumber).toMatch(/^WEB-\d{6}-\d{4,}$/);
    expect(await balance(variant.id)).toBe(2);
    const order = await ctx.repos.orders.findByInvoice(first.invoiceNumber);
    expect(order).toMatchObject({
      status: "pending",
      paymentStatus: "unpaid",
      subtotal: 200_000,
      createdBy: "guest:budi@example.com",
      paymentToken: `fake-${first.invoiceNumber}`,
    });
    expect(order?.items[0]).toMatchObject({
      sku: variant.sku,
      unitPrice: 100_000,
      quantity: 2,
      lineTotal: 200_000,
    });
    expect(typeof order?.total).toBe("number");
  });

  it("webhook expire dua kali mengembalikan stok sekali; settlement setelahnya tidak menghidupkan order", async () => {
    const { variant } = await fixtureWithStock(3);
    const placed = await checkout.execute(
      { ...buyer, items: [{ sku: variant.sku, quantity: 2 }] },
      guest,
    );
    expect(await balance(variant.id)).toBe(1);
    const gross = `${placed.total}.00`;
    const note = (status: string) => ({
      order_id: placed.invoiceNumber,
      status_code: "200",
      gross_amount: gross,
      transaction_status: status,
      signature_key: computeMidtransSignature(
        { orderId: placed.invoiceNumber, statusCode: "200", grossAmount: gross },
        "test-server-key",
      ),
    });
    const webhook = {
      actor: { kind: "webhook" as const, provider: "midtrans" as const },
      requestId: "int-wh",
    };
    await Promise.all([
      notify.execute(note("expire"), webhook),
      notify.execute(note("expire"), webhook),
    ]);
    expect(await balance(variant.id)).toBe(3);
    await notify.execute(note("settlement"), webhook);
    const order = await ctx.repos.orders.findByInvoice(placed.invoiceNumber);
    expect(order).toMatchObject({ status: "cancelled", paymentStatus: "expired", paidAt: null });
    expect(order?.updatedBy).toBe("midtrans");
  });

  it("pembayaran gagal membatalkan order dan mengembalikan stok di DB", async () => {
    const fixture = await createProductFixture(ctx, { variants: [{ price: 13_131_313 - 17_000 }] });
    const [variant] = fixture.variants;
    if (!variant) throw new Error("fixture");
    await ctx.repos.stock.append(
      [
        {
          id: Bun.randomUUIDv7(),
          variantId: variant.id,
          quantity: 2,
          reason: "initial",
          referenceId: null,
          note: null,
        },
      ],
      ctx.actor,
    );
    // ongkir fake: berat 1000 g → 15.000 + 1 × 2.000 = 17.000 → total 13.131.313
    const error = await checkout
      .execute({ ...buyer, items: [{ sku: variant.sku, quantity: 1 }] }, guest)
      .catch((e: unknown) => e);
    expect((error as Error).constructor.name).toBe("PaymentProviderError");
    expect(await balance(variant.id)).toBe(2);
  });
});
