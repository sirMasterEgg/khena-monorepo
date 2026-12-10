import { afterAll, describe, expect, it } from "bun:test";
import type { OrderChannel, OrderStatus, PaymentStatus } from "@khena/shared";
import { createIntegrationContext, unique } from "../../../../tests/helpers/int-context";
import { createProductFixture } from "../../../../tests/helpers/int-fixtures";
import type { NewOrder } from "../../../domain/order/order.repository";
import { UuidV7IdGenerator } from "../../system/uuid-v7-id-generator";
import { DrizzleDashboardQuery } from "./drizzle-dashboard.query";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

const ids = new UuidV7IdGenerator();
const query = new DrizzleDashboardQuery(ctx.db);

// DB uji dipakai bersama dan menumpuk: data periode dibuat di tahun jauh acak supaya rentang
// kueri hanya berisi data test ini. Kondisi "terkini" (pending) diuji dengan selisih.
const YEAR = 3000 + Math.floor(Math.random() * 5000);
const range = (from: string, to: string) => ({
  from: new Date(from),
  to: new Date(to),
});

async function variantFixture() {
  const product = await createProductFixture(ctx, { variants: [{ price: 100_000 }] });
  const [variant] = product.variants;
  if (!variant) throw new Error("fixture");
  return variant;
}

interface OrderSeed {
  at: string;
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  channel?: OrderChannel;
  total?: number;
  quantity?: number;
}

async function seedOrder(variant: { id: string; sku: string }, seed: OrderSeed) {
  const id = ids.next();
  const total = seed.total ?? 100_000;
  const base: NewOrder = {
    id,
    invoiceNumber: `DSH-${unique()}`,
    channel: seed.channel ?? "online",
    orderDate: new Date(seed.at),
    status: seed.status ?? "completed",
    paymentStatus: seed.paymentStatus ?? "paid",
    userId: null,
    customerId: null,
    buyerName: "Pembeli Dashboard",
    buyerEmail: "d@example.com",
    buyerPhone: "0811",
    shippingAddress: "Jl. Uji",
    shippingCity: "Jakarta",
    shippingProvince: "DKI",
    shippingPostalCode: "10110",
    deliveryNotes: null,
    courierCode: null,
    courierService: null,
    trackingNumber: null,
    subtotal: total,
    shippingAmount: 0,
    discountId: null,
    discountCode: null,
    discountAmount: 0,
    total,
    paymentProvider: null,
    paymentToken: null,
    paymentUrl: null,
    paymentType: null,
    paymentExpiresAt: null,
    paidAt: null,
    cancelledAt: null,
    cancelReason: null,
    adminNote: null,
    trackingTokenHash: null,
    paymentMethod: null,
    cashierName: null,
    note: null,
    marketplaceName: null,
    deliveryDate: null,
    deliveryTimeSlot: null,
  };
  const quantity = seed.quantity ?? 1;
  await ctx.repos.orders.create(
    base,
    [
      {
        id: ids.next(),
        orderId: id,
        variantId: variant.id,
        sku: variant.sku,
        productName: "Produk Dashboard",
        colorName: null,
        unitPrice: Math.floor(total / quantity),
        quantity,
        lineTotal: total,
        isPacked: null,
        unitCost: null,
      },
    ],
    ctx.actor,
  );
  return id;
}

describe("DrizzleDashboardQuery (PostgreSQL)", () => {
  it("pendapatan hanya order non-cancelled yang sudah dibayar dalam rentang", async () => {
    const variant = await variantFixture();
    await seedOrder(variant, { at: `${YEAR}-03-10T03:00:00.000Z`, total: 200_000 });
    await seedOrder(variant, { at: `${YEAR}-03-10T04:00:00.000Z`, total: 50_000 });
    await seedOrder(variant, {
      at: `${YEAR}-03-10T05:00:00.000Z`,
      total: 999_000,
      status: "cancelled",
    });
    await seedOrder(variant, {
      at: `${YEAR}-03-10T06:00:00.000Z`,
      total: 888_000,
      status: "pending",
      paymentStatus: "unpaid",
    });
    // Di luar rentang (hari berikutnya menurut Jakarta).
    await seedOrder(variant, { at: `${YEAR}-03-12T03:00:00.000Z`, total: 777_000 });

    const result = await query.summary(
      range(`${YEAR}-03-09T17:00:00.000Z`, `${YEAR}-03-10T17:00:00.000Z`),
    );
    expect(result).toEqual({ totalRevenue: 250_000, totalOrders: 2 });
  });

  it("bucket memakai kalender Jakarta: 18:00 UTC sudah dihitung hari berikutnya", async () => {
    const variant = await variantFixture();
    await seedOrder(variant, { at: `${YEAR}-04-10T03:00:00.000Z`, total: 100_000 });
    await seedOrder(variant, { at: `${YEAR}-04-10T18:00:00.000Z`, total: 30_000 });
    const rows = await query.salesOverview(
      range(`${YEAR}-04-09T17:00:00.000Z`, `${YEAR}-04-11T17:00:00.000Z`),
      "day",
    );
    expect(rows).toEqual([
      { period: `${YEAR}-04-10`, revenue: 100_000, orders: 1 },
      { period: `${YEAR}-04-11`, revenue: 30_000, orders: 1 },
    ]);
  });

  it("group week memakai tanggal Senin dan month memakai tanggal 1", async () => {
    const variant = await variantFixture();
    await seedOrder(variant, { at: `${YEAR}-05-14T03:00:00.000Z`, total: 10_000 });
    await seedOrder(variant, { at: `${YEAR}-05-20T03:00:00.000Z`, total: 20_000 });
    const wide = range(`${YEAR}-04-30T17:00:00.000Z`, `${YEAR}-05-31T17:00:00.000Z`);
    const month = await query.salesOverview(wide, "month");
    expect(month).toEqual([{ period: `${YEAR}-05-01`, revenue: 30_000, orders: 2 }]);
    const week = await query.salesOverview(wide, "week");
    expect(week.reduce((sum, r) => sum + r.revenue, 0)).toBe(30_000);
    for (const row of week) {
      const day = new Date(`${row.period}T00:00:00.000Z`).getUTCDay();
      expect(day).toBe(1);
    }
  });

  it("order terbaru semua status tetapi tanpa kanal POS/marketplace, terbaru dulu", async () => {
    const variant = await variantFixture();
    const older = await seedOrder(variant, {
      at: `${YEAR}-06-10T03:00:00.000Z`,
      status: "pending",
      paymentStatus: "unpaid",
    });
    const newer = await seedOrder(variant, {
      at: `${YEAR}-06-11T03:00:00.000Z`,
      status: "cancelled",
    });
    await seedOrder(variant, { at: `${YEAR}-06-12T03:00:00.000Z`, channel: "pos" });
    await seedOrder(variant, { at: `${YEAR}-06-12T04:00:00.000Z`, channel: "marketplace" });
    const rows = await query.recentOrders(
      range(`${YEAR}-06-01T00:00:00.000Z`, `${YEAR}-06-30T00:00:00.000Z`),
      5,
    );
    expect(rows.map((r) => r.id)).toEqual([newer, older]);
  });

  it("produk terlaris dijumlah per varian, dari order non-cancelled yang dibayar", async () => {
    const a = await variantFixture();
    const b = await variantFixture();
    await seedOrder(a, { at: `${YEAR}-07-10T03:00:00.000Z`, total: 300_000, quantity: 3 });
    await seedOrder(a, { at: `${YEAR}-07-11T03:00:00.000Z`, total: 100_000, quantity: 1 });
    await seedOrder(b, { at: `${YEAR}-07-10T03:00:00.000Z`, total: 500_000, quantity: 2 });
    await seedOrder(b, {
      at: `${YEAR}-07-10T04:00:00.000Z`,
      total: 900_000,
      quantity: 9,
      status: "cancelled",
    });
    const rows = await query.topProducts(
      range(`${YEAR}-07-01T00:00:00.000Z`, `${YEAR}-07-31T00:00:00.000Z`),
      5,
    );
    expect(rows.map((r) => [r.variantId, r.quantitySold, r.revenue])).toEqual([
      [a.id, 4, 400_000],
      [b.id, 2, 500_000],
    ]);
  });

  it("order menunggu tindakan bertambah untuk pending dan processing saja", async () => {
    const variant = await variantFixture();
    const before = await query.ordersAwaitingAction(5);
    await seedOrder(variant, {
      at: `${YEAR}-08-01T03:00:00.000Z`,
      status: "pending",
      paymentStatus: "unpaid",
    });
    await seedOrder(variant, { at: `${YEAR}-08-02T03:00:00.000Z`, status: "processing" });
    await seedOrder(variant, { at: `${YEAR}-08-03T03:00:00.000Z`, status: "shipped" });
    await seedOrder(variant, { at: `${YEAR}-08-04T03:00:00.000Z`, status: "completed" });
    const after = await query.ordersAwaitingAction(5);
    expect(after.total).toBe(before.total + 2);
    expect(after.rows.length).toBeLessThanOrEqual(5);
    // Terlama dulu: urutan naik menurut tanggal order.
    const dates = after.rows.map((r) => r.orderDate.getTime());
    expect(dates).toEqual([...dates].sort((x, y) => x - y));
  });

  it("pesan masuk dihitung per rentang dan yang belum dibaca diambil terbaru dulu", async () => {
    const now = new Date();
    const windowRange = {
      from: new Date(now.getTime() - 60_000),
      to: new Date(now.getTime() + 60_000),
    };
    const beforeMessages = await query.contactMessages(windowRange);
    const beforeUnread = await query.unreadMessages(3);
    await ctx.repos.inquiries.create(
      {
        id: ids.next(),
        name: "Penanya",
        email: `q-${unique()}@example.com`,
        phone: "0811",
        subject: "Tanya dashboard",
        message: "Halo",
        attachmentId: null,
      },
      ctx.actor,
    );
    expect(await query.contactMessages(windowRange)).toBe(beforeMessages + 1);
    const afterUnread = await query.unreadMessages(3);
    expect(afterUnread.total).toBe(beforeUnread.total + 1);
    expect(afterUnread.rows[0]?.subject).toBe("Tanya dashboard");
  });

  it("pelanggan baru dihitung dari joinedAt dalam rentang", async () => {
    const joinedAt = new Date(`${YEAR}-09-10T03:00:00.000Z`);
    await ctx.repos.customers.create(
      {
        id: ids.next(),
        name: "Baru",
        email: `new-${unique()}@example.com`,
        phone: `08${unique().replace(/\D/g, "").padEnd(9, "2").slice(0, 9)}`,
        joinedAt,
        userId: null,
      },
      ctx.actor,
    );
    const count = await query.newCustomers(
      range(`${YEAR}-09-09T17:00:00.000Z`, `${YEAR}-09-10T17:00:00.000Z`),
    );
    expect(count).toBe(1);
  });

  it("draf produk dihitung dari produk berstatus draft", async () => {
    const before = await query.draftProducts(2);
    await createProductFixture(ctx, { status: "draft", variants: [{ price: 1000 }] });
    const after = await query.draftProducts(2);
    expect(after.total).toBe(before.total + 1);
    expect(after.rows.length).toBeLessThanOrEqual(2);
  });
});
