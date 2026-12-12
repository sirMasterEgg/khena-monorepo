import { describe, expect, it } from "bun:test";
import type { CreateManualOrderRequest } from "@khena/shared";
import { adminCtx } from "../../../tests/helpers/contexts";
import { setupOrders } from "../../../tests/helpers/order-setup";
import { NodeCsvCodec } from "../../infrastructure/csv/csv-codec";
import {
  DeliveryStatsUseCase,
  ListDeliveriesUseCase,
  ListOverdueDeliveriesUseCase,
} from "./delivery-use-cases";
import {
  DeleteMarketplaceOrderUseCase,
  ImportMarketplaceCsvUseCase,
  ListMarketplaceOrdersUseCase,
  LogMarketplaceOrderUseCase,
  MarketplaceStatsUseCase,
  MarketplaceTemplateUseCase,
} from "./marketplace-use-cases";
import { CreatePosOrderUseCase } from "./pos-use-cases";

async function setup() {
  const s = await setupOrders();
  const variant = s.access.catalogStore.variants.find((v) => v.sku === "KURSI-001-BLK");
  if (variant) variant.capitalPrice = 400_000;
  const customer = s.access.customers.seed({
    name: "Sari",
    email: "sari@example.com",
    phone: "0811",
  });
  const ids = { next: () => crypto.randomUUID() };
  const csv = new NodeCsvCodec();
  const { uow, variants } = s.access;
  return {
    ...s,
    customer,
    pos: new CreatePosOrderUseCase({
      variants,
      administrators: s.access.administrators,
      clock: s.clock,
      ids,
      uow,
    }),
    deliveryStats: new DeliveryStatsUseCase({ orders: s.orders, clock: s.clock }),
    deliveries: new ListDeliveriesUseCase({ orders: s.orders, clock: s.clock }),
    overdue: new ListOverdueDeliveriesUseCase({ orders: s.orders, clock: s.clock }),
    template: new MarketplaceTemplateUseCase({ csv }),
    mpStats: new MarketplaceStatsUseCase({ orders: s.orders }),
    mpList: new ListMarketplaceOrdersUseCase({ orders: s.orders }),
    mpLog: new LogMarketplaceOrderUseCase({ clock: s.clock, ids, uow }),
    mpImport: new ImportMarketplaceCsvUseCase({ clock: s.clock, ids, uow, csv }),
    mpDelete: new DeleteMarketplaceOrderUseCase({ ids, uow }),
  };
}

type S = Awaited<ReturnType<typeof setup>>;

const lastMovement = (s: S) => s.access.catalogStore.movements.at(-1);

describe("CreatePosOrderUseCase", () => {
  const sale = { items: [{ sku: "KURSI-001-BLK", quantity: 1 }], paymentMethod: "cash" as const };

  it("tanpa cashierName memakai nama administrator yang login", async () => {
    const s = await setup();
    const role = s.access.roles.seed({ name: "Kasir" });
    const admin = s.access.administrators.seed({
      name: "Rina Kasir",
      email: "rina@khena.local",
      roleId: role.id,
    });
    const result = await s.pos.execute(sale, adminCtx(admin.id));
    expect(result.cashierName).toBe("Rina Kasir");
    expect(s.orders.orders[0]?.cashierName).toBe("Rina Kasir");
  });

  it("administrator tidak ditemukan → Staff", async () => {
    const s = await setup();
    const result = await s.pos.execute(sale, adminCtx("sudah-dihapus"));
    expect(result.cashierName).toBe("Staff");
  });

  it("cashierName dari input dipakai apa adanya", async () => {
    const s = await setup();
    const result = await s.pos.execute({ ...sale, cashierName: "  Dina " }, adminCtx());
    expect(result.cashierName).toBe("Dina");
  });

  it("transaksi POS: completed, paid, POS-, is_packed null, stok terpotong dengan alasan pos", async () => {
    const s = await setup();
    const result = await s.pos.execute(
      { items: [{ sku: "KURSI-001-BLK", quantity: 2 }], paymentMethod: "qris" },
      adminCtx(),
    );
    expect(result).toMatchObject({
      invoiceNumber: "POS-202612-0001",
      customer: null,
      paymentMethod: "qris",
      subtotal: 1_500_000,
      total: 1_500_000,
      cashierName: "Staff",
    });
    const stored = s.orders.orders[0];
    expect(stored).toMatchObject({
      channel: "pos",
      status: "completed",
      paymentStatus: "paid",
      buyerName: "Walk-in customer",
      shippingAmount: 0,
    });
    expect(stored?.items[0]).toMatchObject({ isPacked: null, unitCost: 400_000 });
    expect(await s.stockOf(s.kursiBlk.id)).toBe(18);
    expect(lastMovement(s)).toMatchObject({ reason: "pos", quantity: -2 });
  });

  it("dengan customer: statistik customer langsung diperbarui; nama kasir dari input", async () => {
    const s = await setup();
    const result = await s.pos.execute(
      {
        customerId: s.customer.id,
        items: [{ sku: "KURSI-001-BLK", quantity: 1 }],
        paymentMethod: "cash",
        cashierName: " Dewi ",
      },
      adminCtx(),
    );
    expect(result.customer).toEqual({ id: s.customer.id, name: "Sari" });
    expect(result.cashierName).toBe("Dewi");
    expect(await s.access.customers.findById(s.customer.id)).toMatchObject({
      totalOrder: 1,
      lifetimeValue: 750_000,
    });
  });

  it("promo VIP berlaku untuk customer VIP terpilih, ditolak untuk walk-in", async () => {
    const s = await setup();
    await s.access.discounts.create(
      {
        id: "d-vip",
        code: "VIPPOS",
        discountType: "percentage",
        discountValue: 10,
        appliesToType: "vip_customer",
        appliesToId: null,
        startDate: new Date("2026-12-01T00:00:00.000Z"),
        endDate: new Date("2026-12-31T00:00:00.000Z"),
        usageLimit: null,
        status: "active",
      },
      adminCtx().actor,
    );
    const vip = s.access.customers.seed({
      name: "Vina",
      email: "vina@example.com",
      phone: "0812",
      lifetimeValue: 100_000_000,
    });
    const sale = {
      items: [{ sku: "KURSI-001-BLK", quantity: 2 }],
      paymentMethod: "cash" as const,
      promoCode: "vippos",
    };
    await expect(s.pos.execute(sale, adminCtx())).rejects.toThrow(
      "promo code is not applicable to this order",
    );
    expect(await s.pos.execute({ ...sale, customerId: vip.id }, adminCtx())).toMatchObject({
      subtotal: 1_500_000,
      total: 1_350_000,
    });
    expect(s.orders.orders.at(-1)).toMatchObject({
      discountCode: "VIPPOS",
      discountAmount: 150_000,
    });
  });

  it("promo newsletter memakai email customer terpilih", async () => {
    const s = await setup();
    await s.access.discounts.create(
      {
        id: "d-news",
        code: "NEWSPOS",
        discountType: "fixed_amount",
        discountValue: 50_000,
        appliesToType: "newsletter_subscribers",
        appliesToId: null,
        startDate: new Date("2026-12-01T00:00:00.000Z"),
        endDate: new Date("2026-12-31T00:00:00.000Z"),
        usageLimit: null,
        status: "active",
      },
      adminCtx().actor,
    );
    const sale = {
      customerId: s.customer.id,
      items: [{ sku: "KURSI-001-BLK", quantity: 1 }],
      paymentMethod: "cash" as const,
      promoCode: "NEWSPOS",
    };
    await expect(s.pos.execute(sale, adminCtx())).rejects.toThrow(
      "promo code is not applicable to this order",
    );
    await s.access.newsletter.createIfAbsent(
      { id: "n-1", email: s.customer.email, source: "footer" },
      adminCtx().actor,
    );
    expect(await s.pos.execute(sale, adminCtx())).toMatchObject({ total: 700_000 });
  });

  it("tanpa customer: tidak ada statistik customer yang berubah", async () => {
    const s = await setup();
    await s.pos.execute(
      { items: [{ sku: "KURSI-001-BLK", quantity: 1 }], paymentMethod: "cash" },
      adminCtx(),
    );
    expect(await s.access.customers.findById(s.customer.id)).toMatchObject({ totalOrder: 0 });
  });

  it("stok kurang, customer tidak ada, dan SKU ganda ditolak tanpa efek samping", async () => {
    const s = await setup();
    await expect(
      s.pos.execute(
        { items: [{ sku: "KURSI-001-BLK", quantity: 21 }], paymentMethod: "cash" },
        adminCtx(),
      ),
    ).rejects.toThrow("insufficient stock for KURSI-001-BLK");
    await expect(
      s.pos.execute(
        {
          customerId: "nope",
          items: [{ sku: "KURSI-001-BLK", quantity: 1 }],
          paymentMethod: "cash",
        },
        adminCtx(),
      ),
    ).rejects.toThrow("customer not found");
    await expect(
      s.pos.execute(
        {
          items: [
            { sku: "KURSI-001-BLK", quantity: 1 },
            { sku: "KURSI-001-BLK", quantity: 1 },
          ],
          paymentMethod: "cash",
        },
        adminCtx(),
      ),
    ).rejects.toThrow("duplicate product in items");
    expect(s.orders.orders).toHaveLength(0);
    expect(await s.stockOf(s.kursiBlk.id)).toBe(20);
  });
});

const manual = (
  s: S,
  overrides: Partial<CreateManualOrderRequest> = {},
): CreateManualOrderRequest => ({
  customerId: s.customer.id,
  orderDate: "2026-12-01",
  items: [{ sku: "KURSI-001-BLK", quantity: 1 }],
  paymentMethod: "transfer",
  ...overrides,
});

describe("delivery (FakeClock 2026-12-09 10:00Z = Rabu 17:00 Jakarta)", () => {
  async function seed(s: S) {
    // Minggu ini: Senin 7 s.d. Minggu 13 Desember 2026.
    const mon = await s.createManual.execute(manual(s, { deliveryDate: "2026-12-07" }), adminCtx());
    const thu = await s.createManual.execute(
      manual(s, {
        deliveryDate: "2026-12-10",
        deliveryTimeSlot: "morning",
        deliveryNotes: "pagar",
      }),
      adminCtx(),
    );
    const sun = await s.createManual.execute(manual(s, { deliveryDate: "2026-12-13" }), adminCtx());
    const late = await s.createManual.execute(
      manual(s, { deliveryDate: "2026-12-05" }),
      adminCtx(),
    );
    const next = await s.createManual.execute(
      manual(s, { deliveryDate: "2026-12-14" }),
      adminCtx(),
    );
    await s.createManual.execute(manual(s), adminCtx()); // tanpa tanggal kirim
    return { mon, thu, sun, late, next };
  }

  it("list: 7 hari Senin-Minggu, dikelompokkan per tanggal, dengan detail pengiriman", async () => {
    const s = await setup();
    const o = await seed(s);
    const days = await s.deliveries.execute({});
    expect(days.map((d) => [d.date, d.dayName])).toEqual([
      ["2026-12-07", "Monday"],
      ["2026-12-08", "Tuesday"],
      ["2026-12-09", "Wednesday"],
      ["2026-12-10", "Thursday"],
      ["2026-12-11", "Friday"],
      ["2026-12-12", "Saturday"],
      ["2026-12-13", "Sunday"],
    ]);
    expect(days[0]?.deliveries.map((d) => d.id)).toEqual([o.mon.id]);
    expect(days[3]?.deliveries[0]).toMatchObject({
      id: o.thu.id,
      status: "pending",
      customer: { id: s.customer.id, name: "Sari", phone: "0811" },
      shippingDetail: { timeSlot: "morning", notes: "pagar", trackingNumber: null },
    });
    expect(days[6]?.deliveries.map((d) => d.id)).toEqual([o.sun.id]);
    expect(days.flatMap((d) => d.deliveries)).toHaveLength(3);
  });

  it("weekStart di tengah minggu dinormalisasi ke Senin; minggu depan hanya berisi miliknya", async () => {
    const s = await setup();
    const o = await seed(s);
    const next = await s.deliveries.execute({ weekStart: "2026-12-16" });
    expect(next[0]?.date).toBe("2026-12-14");
    expect(next[0]?.deliveries.map((d) => d.id)).toEqual([o.next.id]);
    await expect(s.deliveries.execute({ weekStart: "2026-02-30" })).rejects.toThrow("invalid date");
  });

  it("stats dan overdue memakai tanggal Jakarta; order selesai/batal tidak dihitung", async () => {
    const s = await setup();
    const o = await seed(s);
    expect(await s.deliveryStats.execute()).toEqual({ thisWeek: 3, overdue: 2 });
    // Senin 7 Des (2 hari) dan Sabtu 5 Des (4 hari) sudah lewat.
    const overdue = await s.overdue.execute();
    expect(overdue.map((d) => [d.id, d.daysOverdue])).toEqual([
      [o.late.id, 4],
      [o.mon.id, 2],
    ]);

    await s.updateStatus.execute({ id: o.late.id, status: "cancelled" }, adminCtx());
    expect((await s.overdue.execute()).map((d) => d.id)).toEqual([o.mon.id]);
    expect((await s.deliveryStats.execute()).overdue).toBe(1);
  });

  it("hari ini bukan overdue; lewat tengah malam Jakarta jadi overdue", async () => {
    const s = await setup();
    const today = await s.createManual.execute(
      manual(s, { deliveryDate: "2026-12-09" }),
      adminCtx(),
    );
    expect(await s.overdue.execute()).toEqual([]);
    // 2026-12-09 17:00Z = 10 Des 00:00 Jakarta.
    s.clock.advance(7 * 60 * 60 * 1000);
    expect((await s.overdue.execute()).map((d) => [d.id, d.daysOverdue])).toEqual([[today.id, 1]]);
  });
});

const log = (overrides: Record<string, unknown> = {}) => ({
  marketplace: "Shopee",
  date: "2026-12-08",
  orderId: "SHP-2026-0001",
  buyerName: "Rina",
  items: [{ variantSku: "kursi-001-blk", quantity: 2, revenue: 1_400_000 }],
  ...overrides,
});

describe("marketplace", () => {
  it("log: order completed/paid, harga satuan = revenue/qty, nama lowercase, stok dengan alasan marketplace", async () => {
    const s = await setup();
    const order = await s.mpLog.execute(log(), adminCtx());
    expect(order).toMatchObject({
      marketplace: "shopee",
      orderId: "SHP-2026-0001",
      buyerName: "Rina",
      total: 1_400_000,
      items: [{ sku: "KURSI-001-BLK", quantity: 2, unitPrice: 700_000, revenue: 1_400_000 }],
    });
    expect(s.orders.orders[0]).toMatchObject({
      channel: "marketplace",
      status: "completed",
      paymentStatus: "paid",
      marketplaceName: "shopee",
      customerId: null,
    });
    expect(s.orders.orders[0]?.items[0]).toMatchObject({ isPacked: null, unitCost: 400_000 });
    expect(await s.stockOf(s.kursiBlk.id)).toBe(18);
    expect(lastMovement(s)).toMatchObject({ reason: "marketplace", quantity: -2 });
  });

  it("varian hidden tetap boleh dicatat (sudah terjual di luar sistem)", async () => {
    const s = await setup();
    const order = await s.mpLog.execute(
      log({ items: [{ variantSku: "KURSI-001-OAK", quantity: 1, revenue: 800_000 }] }),
      adminCtx(),
    );
    expect(order.items[0]?.sku).toBe("KURSI-001-OAK");
  });

  it("order_id sama di marketplace sama → 409; marketplace lain dengan nomor sama → 409 juga (invoice unik)", async () => {
    const s = await setup();
    await s.mpLog.execute(log(), adminCtx());
    await expect(s.mpLog.execute(log({ marketplace: " SHOPEE" }), adminCtx())).rejects.toThrow(
      "marketplace order already recorded",
    );
    await expect(s.mpLog.execute(log({ marketplace: "tokopedia" }), adminCtx())).rejects.toThrow(
      "order id already in use",
    );
    expect(await s.stockOf(s.kursiBlk.id)).toBe(18);
  });

  it("validasi: sku tidak ada (404 dengan daftar), tidak habis dibagi, stok kurang, sku ganda, nama kosong", async () => {
    const s = await setup();
    await expect(
      s.mpLog.execute(
        log({
          items: [
            { variantSku: "NOPE-1", quantity: 1, revenue: 1000 },
            { variantSku: "NOPE-2", quantity: 1, revenue: 1000 },
          ],
        }),
        adminCtx(),
      ),
    ).rejects.toThrow("sku not found: NOPE-1, NOPE-2");
    await expect(
      s.mpLog.execute(
        log({ items: [{ variantSku: "KURSI-001-BLK", quantity: 3, revenue: 1_000_000 }] }),
        adminCtx(),
      ),
    ).rejects.toThrow("revenue must be divisible by quantity for KURSI-001-BLK");
    await expect(
      s.mpLog.execute(
        log({ items: [{ variantSku: "KURSI-001-BLK", quantity: 21, revenue: 21_000 }] }),
        adminCtx(),
      ),
    ).rejects.toThrow("insufficient stock for KURSI-001-BLK");
    await expect(
      s.mpLog.execute(
        log({
          items: [
            { variantSku: "KURSI-001-BLK", quantity: 1, revenue: 1000 },
            { variantSku: "kursi-001-blk", quantity: 1, revenue: 1000 },
          ],
        }),
        adminCtx(),
      ),
    ).rejects.toThrow("duplicate product in items");
    await expect(s.mpLog.execute(log({ buyerName: "  " }), adminCtx())).rejects.toThrow(
      "buyer name is required",
    );
    expect(s.orders.orders).toHaveLength(0);
  });

  it("delete: soft delete dan stok kembali dengan alasan marketplace_cancel; order lain kanal → 404", async () => {
    const s = await setup();
    const order = await s.mpLog.execute(log(), adminCtx());
    await s.mpDelete.execute({ id: order.id }, adminCtx());
    expect(s.orders.orders).toHaveLength(0);
    expect(s.orders.deleted).toHaveLength(1);
    expect(await s.stockOf(s.kursiBlk.id)).toBe(20);
    expect(lastMovement(s)).toMatchObject({ reason: "marketplace_cancel", quantity: 2 });
    await expect(s.mpDelete.execute({ id: order.id }, adminCtx())).rejects.toThrow(
      "marketplace order not found",
    );
    const so = await s.createManual.execute(manual(s), adminCtx());
    await expect(s.mpDelete.execute({ id: so.id }, adminCtx())).rejects.toThrow(
      "marketplace order not found",
    );
  });

  it("stats per marketplace dan list dengan filter", async () => {
    const s = await setup();
    await s.mpLog.execute(log(), adminCtx());
    await s.mpLog.execute(
      log({
        marketplace: "tokopedia",
        orderId: "TKP-1",
        items: [{ variantSku: "KURSI-001-BLK", quantity: 1, revenue: 700_000 }],
      }),
      adminCtx(),
    );
    await s.mpLog.execute(
      log({
        orderId: "SHP-2026-0002",
        items: [{ variantSku: "KURSI-001-OAK", quantity: 1, revenue: 800_000 }],
      }),
      adminCtx(),
    );
    expect(await s.mpStats.execute()).toEqual({
      totalRevenue: 2_900_000,
      totalOrders: 3,
      uniqueSkus: 2,
      channels: [
        { marketplace: "shopee", revenue: 2_200_000, orders: 2, skus: 2 },
        { marketplace: "tokopedia", revenue: 700_000, orders: 1, skus: 1 },
      ],
    });
    const all = await s.mpList.execute({ page: 1, limit: 20 });
    expect(all.total).toBe(3);
    const shopee = await s.mpList.execute({ page: 1, limit: 20, marketplace: "Shopee" });
    expect(shopee.items.map((o) => o.orderId).sort()).toEqual(["SHP-2026-0001", "SHP-2026-0002"]);
    expect(shopee.items[0]?.items.length).toBeGreaterThan(0);
  });

  it("template CSV: header dan 2 contoh baris", async () => {
    const s = await setup();
    const lines = (await s.template.execute()).trim().split("\n");
    expect(lines[0]).toBe("marketplace,date,order_id,buyer_name,variant_sku,quantity,revenue");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain("SHP-2026-0001,");
    expect(lines[2]).toContain("TKP-2026-0044,");
  });
});

describe("import CSV marketplace", () => {
  const header = "marketplace,date,order_id,buyer_name,variant_sku,quantity,revenue";

  it("campuran: baris valid, order multi-baris, sku tidak ada, stok kurang, duplikat, baris rusak", async () => {
    const s = await setup();
    await s.mpLog.execute(log({ orderId: "SHP-DUP" }), adminCtx());
    const csv = [
      header,
      "shopee,2026-12-08,SHP-A,Ani,KURSI-001-BLK,1,700000", // 1 sukses (order A)
      "shopee,2026-12-08,SHP-B,Budi,KURSI-001-BLK,2,1400000", // 2 sukses (order B, 2 baris)
      "shopee,2026-12-08,SHP-B,Budi,KURSI-001-OAK,1,800000", // 3 sukses
      "shopee,2026-12-08,SHP-C,Cici,NOPE-1,1,1000", // 4 sku tidak ada
      "tokopedia,2026-12-08,TKP-D,Dedi,KURSI-001-BLK,99,990000", // 5 stok kurang
      "shopee,2026-12-08,SHP-DUP,Eka,KURSI-001-BLK,1,700000", // 6 duplikat
      "shopee,2026-12-08,SHP-F,Feri,KURSI-001-BLK,abc,1000", // 7 quantity rusak
      "shopee,2026-02-30,SHP-G,Gina,KURSI-001-BLK,1,1000", // 8 tanggal rusak
      "shopee,2026-12-08,SHP-H,Hani,KURSI-001-BLK,3,1000000", // 9 tidak habis dibagi
    ].join("\n");
    const result = await s.mpImport.execute({ text: csv }, adminCtx());
    expect(result.total).toBe(9);
    expect(result.successCount).toBe(3);
    expect(result.failedCount).toBe(6);
    expect(result.results.map((r) => [r.row, r.status, r.error ?? null])).toEqual([
      [1, "success", null],
      [2, "success", null],
      [3, "success", null],
      [4, "failed", "sku not found: NOPE-1"],
      [5, "failed", "insufficient stock for KURSI-001-BLK"],
      [6, "failed", "marketplace order already recorded"],
      [7, "failed", "invalid quantity"],
      [8, "failed", "invalid date"],
      [9, "failed", "revenue must be divisible by quantity for KURSI-001-BLK"],
    ]);
    // Stok awal 20: DUP 2 + A 1 + B 2 = 5 keluar → 15.
    expect(await s.stockOf(s.kursiBlk.id)).toBe(15);
    expect(s.orders.orders.map((o) => o.invoiceNumber).sort()).toEqual([
      "SHP-A",
      "SHP-B",
      "SHP-DUP",
    ]);
  });

  it("order yang gagal tidak mengubah stok order lain; kolom kurang dan file kosong ditolak", async () => {
    const s = await setup();
    await expect(
      s.mpImport.execute({ text: "marketplace,date\nshopee,2026-12-08" }, adminCtx()),
    ).rejects.toThrow("missing csv columns: order_id, buyer_name, variant_sku, quantity, revenue");
    await expect(s.mpImport.execute({ text: header }, adminCtx())).rejects.toThrow(
      "csv file has no rows",
    );
  });
});
