import { describe, expect, it } from "bun:test";
import { InMemoryDashboardQuery } from "../../../tests/fakes/in-memory-dashboard.query";
import { InMemoryStockQuery } from "../../../tests/fakes/in-memory-stock.query";
import { setupOrders } from "../../../tests/helpers/order-setup";
import { GetDashboardUseCase, GetPendingTasksUseCase } from "./dashboard-use-cases";

// FakeClock: 2026-12-09T10:00Z = Rabu 17:00 Jakarta, minggu ini Senin 2026-12-07 s/d Minggu 2026-12-13.
async function setup() {
  const s = await setupOrders();
  const dashboard = new InMemoryDashboardQuery();
  const stock = new InMemoryStockQuery(s.access.catalogStore);
  const deps = { dashboard, stock, storage: s.storage, clock: s.clock };
  return {
    ...s,
    dashboard,
    get: new GetDashboardUseCase(deps),
    pending: new GetPendingTasksUseCase(deps),
  };
}

describe("GetDashboardUseCase", () => {
  it("tanpa parameter memakai 30 hari berakhir hari ini dan mengisi bucket kosong dengan 0", async () => {
    const s = await setup();
    s.dashboard.sales = [{ period: "2026-12-09", revenue: 750_000, orders: 1 }];
    s.dashboard.summaryResult = { totalRevenue: 750_000, totalOrders: 1 };
    const result = await s.get.execute({});
    expect(result.period).toEqual({
      startDate: "2026-11-10",
      endDate: "2026-12-09",
      groupBy: "day",
    });
    expect(result.salesOverview).toHaveLength(30);
    expect(result.salesOverview.at(-1)).toEqual({
      period: "2026-12-09",
      revenue: 750_000,
      orders: 1,
    });
    expect(result.salesOverview.filter((p) => p.revenue === 0)).toHaveLength(29);
    expect(result.totalRevenue).toBe(750_000);
  });

  it("periode kosong total tetap menghasilkan semua bucket bernilai 0", async () => {
    const s = await setup();
    const result = await s.get.execute({ startDate: "2026-12-01", endDate: "2026-12-31" });
    expect(result.salesOverview).toHaveLength(31);
    expect(result.salesOverview.every((p) => p.revenue === 0 && p.orders === 0)).toBe(true);
    expect(result.recentOrders).toEqual([]);
    expect(result.topProducts).toEqual([]);
  });

  it("groupBy month menghasilkan bucket tanggal 1 setiap bulan", async () => {
    const s = await setup();
    const year = await s.get.execute({
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      groupBy: "month",
    });
    expect(year.salesOverview).toHaveLength(12);
    expect(year.salesOverview[0]?.period).toBe("2026-01-01");
  });

  it("groupBy week memakai tanggal Senin", async () => {
    const s = await setup();
    const result = await s.get.execute({
      startDate: "2026-12-01",
      endDate: "2026-12-20",
      groupBy: "week",
    });
    expect(result.period).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-20",
      groupBy: "week",
    });
    expect(result.salesOverview.map((p) => p.period)).toEqual([
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
    ]);
  });

  it("rentang dikonversi ke awal hari Jakarta (UTC+7), akhir eksklusif", async () => {
    const s = await setup();
    await s.get.execute({ startDate: "2026-12-07", endDate: "2026-12-07" });
    expect(s.dashboard.lastRange?.from.toISOString()).toBe("2026-12-06T17:00:00.000Z");
    expect(s.dashboard.lastRange?.to.toISOString()).toBe("2026-12-07T17:00:00.000Z");
  });

  it("menolak rentang terbalik, tanggal tidak valid, dan rentang terlalu besar", async () => {
    const s = await setup();
    await expect(
      s.get.execute({ startDate: "2026-12-10", endDate: "2026-12-01" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(
      s.get.execute({ startDate: "2026-13-40", endDate: "2026-13-41" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(
      s.get.execute({ startDate: "2020-01-01", endDate: "2026-12-01" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("memetakan order terbaru, produk terlaris (URL gambar dari storage), dan total pelengkap", async () => {
    const s = await setup();
    s.dashboard.customers = 4;
    s.dashboard.messages = 9;
    s.dashboard.recent = [
      {
        id: "o1",
        invoiceNumber: "INV-1",
        orderDate: new Date("2026-12-08T03:00:00.000Z"),
        buyerName: "Budi",
        total: 100_000,
        status: "pending",
        channel: "online",
      },
    ];
    s.dashboard.top = [
      {
        variantId: "v1",
        sku: "A-1",
        productName: "Kursi",
        colorName: null,
        quantitySold: 3,
        revenue: 300_000,
        imageKey: "products/a.jpg",
      },
      {
        variantId: "v2",
        sku: "B-1",
        productName: "Meja",
        colorName: "Hitam",
        quantitySold: 1,
        revenue: 100_000,
        imageKey: null,
      },
    ];
    const result = await s.get.execute({});
    expect(result.totalNewCustomers).toBe(4);
    expect(result.totalContactMessages).toBe(9);
    expect(result.recentOrders[0]).toEqual({
      id: "o1",
      invoiceNumber: "INV-1",
      orderDate: "2026-12-08T03:00:00.000Z",
      customerName: "Budi",
      total: 100_000,
      status: "pending",
      createdVia: "online",
    });
    expect(result.topProducts[0]?.detailProductId).toBe("v1");
    expect(result.topProducts[0]?.imageUrl).toBe("http://storage.test/products/a.jpg");
    expect(result.topProducts[1]?.imageUrl).toBeNull();
  });

  it("pendingTasks: stok habis/menipis dari stok nyata, pesan, draft, dan order menunggu", async () => {
    const s = await setup();
    s.dashboard.awaiting = [
      {
        id: "o1",
        invoiceNumber: "INV-1",
        orderDate: new Date("2026-12-01T00:00:00.000Z"),
        buyerName: "Budi",
        total: 1,
        status: "pending",
        channel: "online",
      },
      {
        id: "o2",
        invoiceNumber: "INV-2",
        orderDate: new Date("2026-12-02T00:00:00.000Z"),
        buyerName: "Ani",
        total: 1,
        status: "processing",
        channel: "online",
      },
    ];
    s.dashboard.unread = [
      {
        id: "m1",
        name: "X",
        email: "x@y.z",
        subject: "Halo",
        createdAt: new Date("2026-12-08T00:00:00.000Z"),
      },
    ];
    s.dashboard.drafts = [
      { id: "p1", name: "Draf", baseSku: "DRF", updatedAt: new Date("2026-12-08T00:00:00.000Z") },
    ];
    const result = await s.get.execute({});
    // Sofa WHT berstok 0 sehingga habis.
    expect(result.pendingTasks).toMatchObject({
      orderAwaitingFulfillment: 2,
      unreadMessages: 1,
      draftProducts: 1,
    });
    expect(result.pendingTasks.outOfStockProducts).toBeGreaterThanOrEqual(1);
    expect(Object.keys(result.pendingTasks).sort()).toEqual([
      "draftProducts",
      "lowStockProducts",
      "orderAwaitingFulfillment",
      "outOfStockProducts",
      "unreadMessages",
    ]);
  });
});

describe("GetPendingTasksUseCase", () => {
  it("mengisi lima bucket dengan total sebenarnya dan items dibatasi limit", async () => {
    const s = await setup();
    s.dashboard.awaiting = Array.from({ length: 3 }, (_, i) => ({
      id: `o${i}`,
      invoiceNumber: `INV-${i}`,
      orderDate: new Date("2026-12-01T00:00:00.000Z"),
      buyerName: "Budi",
      total: 10,
      status: i === 0 ? ("pending" as const) : ("processing" as const),
      channel: "online" as const,
    }));
    const result = await s.pending.execute({ limit: 2 });
    expect(result.orderAwaitingAction.total).toBe(3);
    expect(result.orderAwaitingAction.items).toHaveLength(2);
    expect(Object.keys(result).sort()).toEqual([
      "draftProducts",
      "lowStockProducts",
      "orderAwaitingAction",
      "outOfStockProducts",
      "unreadMessages",
    ]);
    expect(result.outOfStockProducts.items.every((i) => i.quantity <= 0)).toBe(true);
  });

  it("limit bawaan 5 dan bucket kosong tetap berbentuk {total: 0, items: []}", async () => {
    const s = await setup();
    const result = await s.pending.execute({});
    expect(result.unreadMessages).toEqual({ total: 0, items: [] });
    expect(result.draftProducts).toEqual({ total: 0, items: [] });
  });
});
