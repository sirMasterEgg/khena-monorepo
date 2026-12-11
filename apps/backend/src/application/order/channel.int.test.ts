import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext, unique } from "../../../tests/helpers/int-context";
import { createProductFixture } from "../../../tests/helpers/int-fixtures";
import { rejectionOf } from "../../../tests/helpers/rejection";
import { NodeCsvCodec } from "../../infrastructure/csv/csv-codec";
import { SystemClock } from "../../infrastructure/system/system-clock";
import { UuidV7IdGenerator } from "../../infrastructure/system/uuid-v7-id-generator";
import {
  DeleteMarketplaceOrderUseCase,
  ImportMarketplaceCsvUseCase,
  LogMarketplaceOrderUseCase,
} from "./marketplace-use-cases";
import { CreatePosOrderUseCase } from "./pos-use-cases";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

const ids = new UuidV7IdGenerator();
const clock = new SystemClock();
const actx = { actor: ctx.actor, requestId: "int-test" };

const pos = new CreatePosOrderUseCase({
  variants: ctx.repos.variants,
  administrators: ctx.repos.administrators,
  clock,
  ids,
  uow: ctx.uow,
});
const mpLog = new LogMarketplaceOrderUseCase({ clock, ids, uow: ctx.uow });
const mpDelete = new DeleteMarketplaceOrderUseCase({ ids, uow: ctx.uow });
const mpImport = new ImportMarketplaceCsvUseCase({
  clock,
  ids,
  uow: ctx.uow,
  csv: new NodeCsvCodec(),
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
  return variant;
}

const balance = async (variantId: string) =>
  (await ctx.repos.stock.balances([variantId])).get(variantId);

describe("POS (PostgreSQL)", () => {
  it("memotong stok, order completed tanpa pembeli, statistik customer ikut naik", async () => {
    const variant = await fixture(5);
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
    const anon = await pos.execute(
      { items: [{ sku: variant.sku, quantity: 1 }], paymentMethod: "cash" },
      actx,
    );
    const withCustomer = await pos.execute(
      {
        customerId: customer.id,
        items: [{ sku: variant.sku, quantity: 2 }],
        paymentMethod: "qris",
      },
      actx,
    );
    expect(anon.invoiceNumber).toMatch(/^POS-\d{6}-\d{4}$/);
    expect(await balance(variant.id)).toBe(2);
    const stored = await ctx.repos.orders.findById(withCustomer.id);
    expect(stored).toMatchObject({ channel: "pos", status: "completed", paymentMethod: "qris" });
    expect(await ctx.repos.customers.findById(customer.id)).toMatchObject({
      totalOrder: 1,
      lifetimeValue: 200_000,
    });
  });
});

describe("marketplace (PostgreSQL)", () => {
  const orderId = () => `INT-${unique()}`;

  it("log, stats, delete mengembalikan stok, dan nomor bisa dicatat ulang setelah dihapus", async () => {
    const variant = await fixture(10);
    const before = await ctx.repos.orders.marketplaceStats();
    const id = orderId();
    const input = {
      marketplace: "Shopee",
      date: "2026-12-08",
      orderId: id,
      buyerName: "Rina",
      items: [{ variantSku: variant.sku, quantity: 2, revenue: 300_000 }],
    };
    const order = await mpLog.execute(input, actx);
    expect(await balance(variant.id)).toBe(8);
    expect(await ctx.repos.orders.findMarketplaceOrder("shopee", id)).toMatchObject({
      id: order.id,
      marketplaceName: "shopee",
    });

    const after = await ctx.repos.orders.marketplaceStats();
    expect(after.totalRevenue).toBe(before.totalRevenue + 300_000);
    expect(after.totalOrders).toBe(before.totalOrders + 1);
    const shopee = (stats: typeof after) => stats.channels.find((c) => c.marketplace === "shopee");
    expect(shopee(after)?.revenue).toBe((shopee(before)?.revenue ?? 0) + 300_000);

    expect((await rejectionOf(mpLog.execute(input, actx))).message).toContain(
      "marketplace order already recorded",
    );

    await mpDelete.execute({ id: order.id }, actx);
    expect(await balance(variant.id)).toBe(10);
    expect(await ctx.repos.orders.findById(order.id)).toBeNull();
    expect(await ctx.repos.orders.findMarketplaceOrder("shopee", id)).toBeNull();
    expect((await ctx.repos.orders.marketplaceStats()).totalOrders).toBe(before.totalOrders);
    // Item ikut ter-soft-delete dan ledger append-only tetap utuh (jual + kembali).
    await mpLog.execute(input, actx);
    expect(await balance(variant.id)).toBe(8);
  });

  it("import campuran: satu order gagal tidak membatalkan order lain; stok dua order bersaing", async () => {
    const variant = await fixture(3);
    const a = orderId();
    const b = orderId();
    const c = orderId();
    const csv = [
      "marketplace,date,order_id,buyer_name,variant_sku,quantity,revenue",
      `tokopedia,2026-12-08,${a},Ani,${variant.sku},2,200000`,
      `tokopedia,2026-12-08,${b},Budi,${variant.sku},2,200000`, // stok tinggal 1 → gagal
      `tokopedia,2026-12-08,${c},Cici,${variant.sku},1,100000`,
    ].join("\n");
    const result = await mpImport.execute({ text: csv }, actx);
    expect(result).toMatchObject({ total: 3, successCount: 2, failedCount: 1 });
    expect(result.results[1]).toMatchObject({
      status: "failed",
      error: "insufficient stock for " + variant.sku,
    });
    expect(await balance(variant.id)).toBe(0);
  });

  it("dua pencatatan bersamaan untuk stok 1: tepat satu berhasil", async () => {
    const variant = await fixture(1);
    const item = [{ variantSku: variant.sku, quantity: 1, revenue: 50_000 }];
    const results = await Promise.allSettled([
      mpLog.execute(
        {
          marketplace: "lazada",
          date: "2026-12-08",
          orderId: orderId(),
          buyerName: "X",
          items: item,
        },
        actx,
      ),
      mpLog.execute(
        {
          marketplace: "lazada",
          date: "2026-12-08",
          orderId: orderId(),
          buyerName: "Y",
          items: item,
        },
        actx,
      ),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await balance(variant.id)).toBe(0);
  });
});

describe("delivery (PostgreSQL)", () => {
  it("listDeliveries memfilter rentang tanggal, status, dan beforeDay", async () => {
    const variant = await fixture(5);
    const customer = await ctx.repos.customers.create(
      {
        id: ids.next(),
        name: "Dewi",
        email: `dewi-${unique()}@example.com`,
        phone: `08${unique().replace(/\D/g, "").padEnd(9, "2").slice(0, 9)}`,
        joinedAt: new Date(),
        userId: null,
      },
      ctx.actor,
    );
    const mk = async (day: string) => {
      const orderId = ids.next();
      await ctx.repos.orders.create(
        {
          id: orderId,
          invoiceNumber: `SO-INT-${unique()}`,
          channel: "order_sales",
          orderDate: new Date(),
          status: "pending",
          paymentStatus: "paid",
          userId: null,
          customerId: customer.id,
          buyerName: customer.name,
          buyerEmail: customer.email,
          buyerPhone: customer.phone,
          shippingAddress: null,
          shippingCity: null,
          shippingProvince: null,
          shippingPostalCode: null,
          deliveryNotes: null,
          courierCode: null,
          courierService: null,
          trackingNumber: null,
          subtotal: 1,
          shippingAmount: 0,
          discountId: null,
          discountCode: null,
          discountAmount: 0,
          total: 1,
          paymentProvider: null,
          paymentToken: null,
          paymentUrl: null,
          paymentType: null,
          paymentExpiresAt: null,
          paidAt: new Date(),
          cancelledAt: null,
          cancelReason: null,
          adminNote: null,
          trackingTokenHash: null,
          paymentMethod: "cash",
          cashierName: null,
          note: null,
          marketplaceName: null,
          deliveryDate: day,
          deliveryTimeSlot: "morning",
        },
        [
          {
            id: ids.next(),
            orderId,
            variantId: variant.id,
            sku: variant.sku,
            productName: "X",
            colorName: null,
            unitPrice: 1,
            quantity: 1,
            lineTotal: 1,
            isPacked: false,
            unitCost: null,
          },
        ],
        ctx.actor,
      );
      return orderId;
    };
    // Tahun acak jauh di depan supaya tidak bercampur dengan data test lain (DB dipakai bersama).
    const Y = 3000 + Math.floor(Math.random() * 5000);
    const early = await mk(`${Y}-03-03`);
    const mid = await mk(`${Y}-03-05`);
    const late = await mk(`${Y}-03-09`);
    const range = await ctx.repos.orders.listDeliveries({
      statuses: ["pending"],
      fromDay: `${Y}-03-03`,
      toDay: `${Y}-03-05`,
    });
    expect(range.map((o) => o.id)).toEqual([early, mid]);
    expect(range[0]?.deliveryDate).toBe(`${Y}-03-03`);
    const before = await ctx.repos.orders.listDeliveries({
      statuses: ["pending"],
      fromDay: `${Y}-01-01`,
      beforeDay: `${Y}-03-05`,
    });
    expect(before.map((o) => o.id)).toEqual([early]);
    const none = await ctx.repos.orders.listDeliveries({
      statuses: ["completed"],
      fromDay: `${Y}-03-01`,
      toDay: `${Y}-03-31`,
    });
    expect(none).toEqual([]);
    expect(
      (
        await ctx.repos.orders.listDeliveries({
          statuses: ["pending"],
          fromDay: `${Y}-03-09`,
          toDay: `${Y}-03-09`,
        })
      ).map((o) => o.id),
    ).toEqual([late]);
  });
});
