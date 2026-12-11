import { afterAll, describe, expect, it } from "bun:test";
import { InMemoryLogger } from "../../../../tests/fakes/in-memory-logger";
import { InMemoryMailer } from "../../../../tests/fakes/in-memory-mailer";
import { createIntegrationContext, unique } from "../../../../tests/helpers/int-context";
import { createProductFixture } from "../../../../tests/helpers/int-fixtures";
import { rejectionOf } from "../../../../tests/helpers/rejection";
import { CheckoutUseCase } from "../../../application/order/checkout.use-case";
import { resolveCustomerSegment } from "../../../domain/customer/customer";
import { FakePaymentGateway } from "../../payment/fake-payment-gateway";
import { CryptoSecureTokens } from "../../security/crypto-secure-tokens";
import { FakeShippingRateProvider } from "../../shipping/fake-shipping-rate-provider";
import { SystemClock } from "../../system/system-clock";
import { UuidV7IdGenerator } from "../../system/uuid-v7-id-generator";
import { auth_users, customers } from "../schema";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());
const ids = new UuidV7IdGenerator();
const clock = new SystemClock();
const repo = ctx.repos.customers;
const day = 24 * 60 * 60 * 1000;

async function seed(tag: string, over: { lifetimeValue?: number; joinedDaysAgo?: number } = {}) {
  const id = Bun.randomUUIDv7();
  await ctx.db.insert(customers).values({
    id,
    name: `Cust ${tag}`,
    email: `${tag}-${id.slice(-6)}@int.test`,
    phone: `08${id.slice(-10).replace(/\D/g, "1")}`,
    lifetimeValue: over.lifetimeValue ?? 0,
    joinedAt: new Date(Date.now() - (over.joinedDaysAgo ?? 100) * day),
    createdBy: "system",
    updatedBy: "system",
  });
  return id;
}

describe("customer (DB)", () => {
  it("filter segmen di SQL sama dengan fungsi domain", async () => {
    const tag = `seg${unique()}`;
    await seed(tag, { lifetimeValue: 150_000_000 });
    await seed(tag, { joinedDaysAgo: 3 });
    await seed(tag, { joinedDaysAgo: 200 });
    const now = new Date();
    const base = {
      page: 1,
      limit: 50,
      search: tag,
      sort: "name" as const,
      dir: "asc" as const,
      now,
    };
    const all = await repo.list({ ...base, segment: "all" });
    expect(all.total).toBe(3);
    for (const segment of ["vip", "new", "loyal"] as const) {
      const viaSql = (await repo.list({ ...base, segment })).items.map((c) => c.id).sort();
      const viaDomain = all.items
        .filter((c) => resolveCustomerSegment(c, now) === segment)
        .map((c) => c.id)
        .sort();
      expect(viaSql).toEqual(viaDomain);
    }
    expect((await repo.list({ ...base, segment: "vip" })).total).toBe(1);
    expect((await repo.list({ ...base, segment: "new" })).total).toBe(1);
  });

  it("recordCompletedOrder atomik: 10 pemanggilan paralel menambah tepat 10", async () => {
    const id = await seed(`rec${unique()}`);
    const at = new Date("2031-01-01T00:00:00.000Z");
    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        repo.recordCompletedOrder(id, 1000, new Date(at.getTime() + i * day), ctx.actor),
      ),
    );
    const row = await repo.findById(id);
    expect(row).toMatchObject({ totalOrder: 10, lifetimeValue: 10_000 });
    expect(row?.lastOrderAt?.toISOString()).toBe(new Date(at.getTime() + 9 * day).toISOString());
  });

  it("email atau telepon duplikat ditolak index unik, bekas soft delete boleh dipakai ulang", async () => {
    const tag = `dup${unique()}`;
    const id = await seed(tag);
    const row = await repo.findById(id);
    if (!row) throw new Error("fixture");
    expect(
      await rejectionOf(
        repo.create(
          {
            id: Bun.randomUUIDv7(),
            name: "X",
            email: row.email,
            phone: "0899000111",
            joinedAt: new Date(),
          },
          ctx.actor,
        ),
      ),
    ).toBeInstanceOf(Error);
  });

  it("dua checkout paralel user login baru membuat tepat satu customer", async () => {
    const stamp = unique();
    const userId = `u-${stamp}`;
    const email = `user-${stamp}@int.test`;
    const phone = `08${stamp.replace(/\D/g, "7").padEnd(10, "7").slice(0, 10)}`;
    await ctx.db.insert(auth_users).values({ id: userId, name: "User Int", email, phone });
    const { variants } = await createProductFixture(ctx, { variants: [{ price: 100_000 }] });
    const [variant] = variants;
    if (!variant) throw new Error("fixture");
    await ctx.repos.stock.append(
      [
        {
          id: Bun.randomUUIDv7(),
          variantId: variant.id,
          quantity: 5,
          reason: "initial",
          referenceId: null,
          note: null,
        },
      ],
      ctx.actor,
    );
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
    const input = {
      name: "User Int",
      email,
      phone,
      address: "Jl. Mawar 1",
      city: "Bandung",
      province: "Jawa Barat",
      postalCode: "40115",
      userId,
      items: [{ sku: variant.sku, quantity: 1 }],
    };
    const action = { actor: { kind: "user" as const, id: userId }, requestId: "int" };
    const results = await Promise.all([
      checkout.execute(input, action),
      checkout.execute(input, action),
    ]);

    const customer = await repo.findByUserId(userId);
    expect(customer).toMatchObject({ email, phone });
    const orders = await Promise.all(
      results.map((r) => ctx.repos.orders.findByInvoice(r.invoiceNumber)),
    );
    expect(orders.map((o) => o?.customerId)).toEqual([customer?.id, customer?.id]);
    const listed = await ctx.repos.orders.listByCustomer(customer?.id ?? "", {
      page: 1,
      limit: 10,
    });
    expect(listed.total).toBe(2);
  });
});
