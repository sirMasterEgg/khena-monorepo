import { afterAll, describe, expect, it } from "bun:test";
import { InMemoryFileStorage } from "../../../tests/fakes/in-memory-file-storage";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import { createIntegrationContext, unique } from "../../../tests/helpers/int-context";
import { createProductFixture } from "../../../tests/helpers/int-fixtures";
import { DrizzleOrderCatalogQuery } from "../../infrastructure/db/queries/drizzle-order-catalog.query";
import { FakeShippingRateProvider } from "../../infrastructure/shipping/fake-shipping-rate-provider";
import { SystemClock } from "../../infrastructure/system/system-clock";
import { UuidV7IdGenerator } from "../../infrastructure/system/uuid-v7-id-generator";
import { CreateManualOrderUseCase, MarkOrderPackedUseCase } from "./order-admin-use-cases";
import { UpdateOrderStatusUseCase } from "./update-order-status.use-case";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

const ids = new UuidV7IdGenerator();
const clock = new SystemClock();
const catalog = new DrizzleOrderCatalogQuery(ctx.db);
const storage = new InMemoryFileStorage();
const actx = { actor: ctx.actor, requestId: "int-test" };

const createManual = new CreateManualOrderUseCase({
  variants: ctx.repos.variants,
  shipping: new FakeShippingRateProvider(),
  clock,
  ids,
  uow: ctx.uow,
  catalog,
  storage,
});
const markPacked = new MarkOrderPackedUseCase({ uow: ctx.uow, catalog, storage });
const updateStatus = new UpdateOrderStatusUseCase({
  clock,
  ids,
  uow: ctx.uow,
  logger: new InMemoryLogger(),
  catalog,
  storage,
});

async function fixture(stock: number) {
  const product = await createProductFixture(ctx, { variants: [{ price: 100_000 }] });
  const [variant] = product.variants;
  if (!variant) throw new Error("fixture");
  await ctx.repos.stock.append(
    [
      {
        id: ids.next(),
        variantId: variant.id,
        quantity: stock,
        reason: "initial",
        referenceId: null,
        note: null,
      },
    ],
    ctx.actor,
  );
  const customer = await ctx.repos.customers.create(
    {
      id: ids.next(),
      name: "Sari",
      email: `sari-${unique()}@example.com`,
      phone: `08${unique().replace(/\D/g, "").padEnd(9, "1").slice(0, 9)}`,
      joinedAt: new Date(),
      userId: null,
    },
    ctx.actor,
  );
  return { variant, customer };
}

const body = (customerId: string, sku: string, quantity: number) => ({
  customerId,
  orderDate: "2026-12-09",
  items: [{ sku, quantity }],
  paymentMethod: "cash" as const,
  shippingAmount: 0,
});

describe("order sales (PostgreSQL)", () => {
  it("create memotong stok, kolom pembeli nullable tersimpan, cancel mengembalikan stok", async () => {
    const { variant, customer } = await fixture(10);
    const order = await createManual.execute(body(customer.id, variant.sku, 3), actx);
    expect(order).toMatchObject({
      channel: "order_sales",
      status: "pending",
      paymentStatus: "paid",
    });
    expect(order.items[0]).toMatchObject({ isPacked: false, quantity: 3 });
    expect((await ctx.repos.stock.balances([variant.id])).get(variant.id)).toBe(7);

    const stored = await ctx.repos.orders.findById(order.id);
    expect(stored).toMatchObject({
      channel: "order_sales",
      shippingAddress: null,
      paymentProvider: null,
      trackingTokenHash: null,
      paymentMethod: "cash",
    });

    await updateStatus.execute({ id: order.id, status: "cancelled" }, actx);
    expect((await ctx.repos.stock.balances([variant.id])).get(variant.id)).toBe(10);
  });

  it("mark packed tersimpan; findByIds mengikuti urutan input", async () => {
    const { variant, customer } = await fixture(10);
    const a = await createManual.execute(body(customer.id, variant.sku, 1), actx);
    const b = await createManual.execute(body(customer.id, variant.sku, 1), actx);
    const itemId = a.items[0]?.id ?? "";
    await markPacked.execute({ id: a.id, itemId, isPacked: true }, actx);
    const found = await ctx.repos.orders.findByIds([b.id, a.id]);
    expect(found.map((o) => o.id)).toEqual([b.id, a.id]);
    expect(found[1]?.items[0]?.isPacked).toBe(true);
  });

  it("dua order sales bersamaan untuk stok 1: tepat satu berhasil", async () => {
    const { variant, customer } = await fixture(1);
    const results = await Promise.allSettled([
      createManual.execute(body(customer.id, variant.sku, 1), actx),
      createManual.execute(body(customer.id, variant.sku, 1), actx),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected");
    const reason: unknown = rejected?.status === "rejected" ? rejected.reason : undefined;
    expect(reason instanceof Error ? reason.message : "").toContain("insufficient stock");
    expect((await ctx.repos.stock.balances([variant.id])).get(variant.id)).toBe(0);
  });

  it("stats dan list filter channel membaca data nyata", async () => {
    const { variant, customer } = await fixture(5);
    const order = await createManual.execute(body(customer.id, variant.sku, 1), actx);
    const stats = await ctx.repos.orders.stats();
    expect(stats.totalOrders).toBeGreaterThanOrEqual(1);
    expect(stats.countsByStatus.pending).toBeGreaterThanOrEqual(1);
    const list = await ctx.repos.orders.listForAdmin({
      page: 1,
      limit: 100,
      channel: "order_sales",
      statuses: ["pending", "processing"],
      sort: "newest",
    });
    expect(list.items.some((row) => row.order.id === order.id)).toBe(true);
    expect(list.items.every((row) => row.order.channel === "order_sales")).toBe(true);
  });

  it("pencarian varian dan bobot membaca katalog nyata", async () => {
    const { variant } = await fixture(4);
    const rows = await catalog.searchVariants(variant.sku, 5);
    expect(rows[0]).toMatchObject({ sku: variant.sku, stock: 4 });
    expect((await catalog.weights([variant.id])).get(variant.id)).toBeGreaterThan(0);
  });
});
