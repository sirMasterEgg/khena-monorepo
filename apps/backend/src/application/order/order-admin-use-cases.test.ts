import { describe, expect, it } from "bun:test";
import type { CreateManualOrderRequest } from "@khena/shared";
import { adminCtx } from "../../../tests/helpers/contexts";
import { type OrderSetup, setupOrders } from "../../../tests/helpers/order-setup";
import { CreateDiscountUseCase } from "../discount/discount-use-cases";

async function setup() {
  const s = await setupOrders();
  const variant = s.access.catalogStore.variants.find((v) => v.sku === "KURSI-001-BLK");
  if (variant) variant.capitalPrice = 400_000;
  const customer = s.access.customers.seed({
    name: "Sari",
    email: "sari@example.com",
    phone: "0811",
  });
  return { ...s, customer };
}

type S = Awaited<ReturnType<typeof setup>>;

function manual(s: S, overrides: Partial<CreateManualOrderRequest> = {}): CreateManualOrderRequest {
  return {
    customerId: s.customer.id,
    orderDate: "2026-12-09",
    items: [{ sku: "KURSI-001-BLK", quantity: 2 }],
    paymentMethod: "transfer",
    ...overrides,
  };
}

const stockOf = (s: OrderSetup, variantId: string) => s.stockOf(variantId);

describe("CreateManualOrderUseCase", () => {
  it("membuat order sales: SO-, pending, paid, is_packed false, HPP snapshot, stok terpotong", async () => {
    const s = await setup();
    const order = await s.createManual.execute(manual(s, { shippingAmount: 20_000 }), adminCtx());
    expect(order).toMatchObject({
      invoiceNumber: "SO-202612-0001",
      channel: "order_sales",
      status: "pending",
      paymentStatus: "paid",
      paymentMethod: "transfer",
      subtotal: 1_500_000,
      shippingAmount: 20_000,
      total: 1_520_000,
      buyer: { name: "Sari", email: "sari@example.com", phone: "0811" },
    });
    expect(order.items[0]).toMatchObject({ isPacked: false, unitCost: 400_000, quantity: 2 });
    expect(await stockOf(s, s.kursiBlk.id)).toBe(18);
    const movement = s.access.catalogStore.movements.at(-1);
    expect(movement).toMatchObject({ reason: "order_sales", quantity: -2 });
  });

  it("nomor invoice berurutan", async () => {
    const s = await setup();
    await s.createManual.execute(manual(s), adminCtx());
    const second = await s.createManual.execute(manual(s), adminCtx());
    expect(second.invoiceNumber).toBe("SO-202612-0002");
  });

  it("ongkir dihitung dari penyedia kalau ada alamat dan shippingAmount kosong", async () => {
    const s = await setup();
    const order = await s.createManual.execute(
      manual(s, {
        shipping: {
          address: "Jl. Mawar 1",
          city: "Bandung",
          province: "Jawa Barat",
          postalCode: "40111",
        },
      }),
      adminCtx(),
    );
    // 2 × 6000 g → ongkir fake 39.000
    expect(order.shippingAmount).toBe(39_000);
    expect(order.shipping).toMatchObject({ address: "Jl. Mawar 1", postalCode: "40111" });
  });

  it("tanpa alamat dan tanpa ongkir manual: ongkir 0", async () => {
    const s = await setup();
    expect((await s.createManual.execute(manual(s), adminCtx())).shippingAmount).toBe(0);
  });

  it("promo dari mesin 14 ikut dihitung", async () => {
    const s = await setup();
    const discounts = s.access.discounts;
    await new CreateDiscountUseCase({
      discounts,
      ids: { next: () => crypto.randomUUID() },
      clock: s.clock,
    }).execute(
      {
        code: "HEMAT10",
        discountType: "percentage",
        discountValue: 10,
        appliesToType: "all_products",
        startDate: "2026-12-01T00:00:00.000Z",
        endDate: "2026-12-31T00:00:00.000Z",
        status: "active",
      },
      adminCtx(),
    );
    const order = await s.createManual.execute(manual(s, { promoCode: "hemat10" }), adminCtx());
    expect(order).toMatchObject({
      discountCode: "HEMAT10",
      discountAmount: 150_000,
      total: 1_350_000,
    });
  });

  it("stok kurang → 400 dan tidak ada order atau ledger baru", async () => {
    const s = await setup();
    await expect(
      s.createManual.execute(
        manual(s, { items: [{ sku: "KURSI-001-BLK", quantity: 21 }] }),
        adminCtx(),
      ),
    ).rejects.toThrow("insufficient stock for KURSI-001-BLK");
    expect(s.orders.orders).toHaveLength(0);
    expect(await stockOf(s, s.kursiBlk.id)).toBe(20);
  });

  it("customer tidak ada → 404", async () => {
    const s = await setup();
    await expect(
      s.createManual.execute(manual(s, { customerId: "nope" }), adminCtx()),
    ).rejects.toThrow("customer not found");
    expect(await stockOf(s, s.kursiBlk.id)).toBe(20);
  });

  it("item kosong, SKU ganda, SKU tidak tersedia, tanggal salah", async () => {
    const s = await setup();
    await expect(s.createManual.execute(manual(s, { items: [] }), adminCtx())).rejects.toThrow(
      "items must not be empty",
    );
    await expect(
      s.createManual.execute(
        manual(s, {
          items: [
            { sku: "KURSI-001-BLK", quantity: 1 },
            { sku: "KURSI-001-BLK", quantity: 1 },
          ],
        }),
        adminCtx(),
      ),
    ).rejects.toThrow("duplicate product in items");
    await expect(
      s.createManual.execute(manual(s, { items: [{ sku: "TIDAK-ADA", quantity: 1 }] }), adminCtx()),
    ).rejects.toThrow("product not available: TIDAK-ADA");
    await expect(
      s.createManual.execute(manual(s, { orderDate: "2026-02-30" }), adminCtx()),
    ).rejects.toThrow("invalid date");
    await expect(
      s.createManual.execute(manual(s, { deliveryDate: "2026-12-01" }), adminCtx()),
    ).rejects.toThrow("delivery date must not be before order date");
  });

  it("membatalkan order sales mengembalikan stok dengan alasan order_sales_cancel", async () => {
    const s = await setup();
    const order = await s.createManual.execute(manual(s), adminCtx());
    await s.updateStatus.execute({ id: order.id, status: "cancelled" }, adminCtx());
    expect(await stockOf(s, s.kursiBlk.id)).toBe(20);
    expect(s.access.catalogStore.movements.at(-1)).toMatchObject({
      reason: "order_sales_cancel",
      quantity: 2,
    });
  });

  it("order sales selesai memperbarui statistik customer", async () => {
    const s = await setup();
    const order = await s.createManual.execute(manual(s), adminCtx());
    await s.updateStatus.execute({ id: order.id, status: "processing" }, adminCtx());
    await s.updateStatus.execute(
      { id: order.id, status: "shipped", trackingNumber: "JNE123" },
      adminCtx(),
    );
    await s.updateStatus.execute({ id: order.id, status: "completed" }, adminCtx());
    const customer = await s.access.customers.findById(s.customer.id);
    expect(customer).toMatchObject({ totalOrder: 1, lifetimeValue: 1_500_000 });
  });
});

describe("MarkOrderPackedUseCase dan UpdateOrderDetailsUseCase", () => {
  it("menandai item packed dan membatalkannya", async () => {
    const s = await setup();
    const order = await s.createManual.execute(manual(s), adminCtx());
    const itemId = order.items[0]?.id ?? "";
    const packed = await s.markPacked.execute({ id: order.id, itemId, isPacked: true }, adminCtx());
    expect(packed.items[0]?.isPacked).toBe(true);
    const unpacked = await s.markPacked.execute(
      { id: order.id, itemId, isPacked: false },
      adminCtx(),
    );
    expect(unpacked.items[0]?.isPacked).toBe(false);
  });

  it("item dari order lain → 404; order selesai/batal → 400", async () => {
    const s = await setup();
    const order = await s.createManual.execute(manual(s), adminCtx());
    await expect(
      s.markPacked.execute({ id: order.id, itemId: "bukan-item", isPacked: true }, adminCtx()),
    ).rejects.toThrow("order item not found");
    await expect(
      s.markPacked.execute({ id: "tidak-ada", itemId: "x", isPacked: true }, adminCtx()),
    ).rejects.toThrow("order not found");
    await s.updateStatus.execute({ id: order.id, status: "cancelled" }, adminCtx());
    await expect(
      s.markPacked.execute(
        { id: order.id, itemId: order.items[0]?.id ?? "", isPacked: true },
        adminCtx(),
      ),
    ).rejects.toThrow("cannot pack item on cancelled order");
  });

  it("update details: hanya field yang dikirim berubah; null menghapus", async () => {
    const s = await setup();
    const order = await s.createManual.execute(
      manual(s, { deliveryDate: "2026-12-12", deliveryTimeSlot: "morning", note: "awal" }),
      adminCtx(),
    );
    const updated = await s.updateDetails.execute(
      { id: order.id, deliveryTimeSlot: "evening", adminNote: " catatan " },
      adminCtx(),
    );
    expect(updated).toMatchObject({
      deliveryDate: "2026-12-12",
      deliveryTimeSlot: "evening",
      note: "awal",
      adminNote: "catatan",
    });
    const cleared = await s.updateDetails.execute({ id: order.id, deliveryDate: null }, adminCtx());
    expect(cleared.deliveryDate).toBeNull();
  });

  it("update details ditolak untuk order batal dan tanggal tidak nyata", async () => {
    const s = await setup();
    const order = await s.createManual.execute(manual(s), adminCtx());
    await expect(
      s.updateDetails.execute({ id: order.id, deliveryDate: "2026-13-40" }, adminCtx()),
    ).rejects.toThrow("invalid date");
    await s.updateStatus.execute({ id: order.id, status: "cancelled" }, adminCtx());
    await expect(s.updateDetails.execute({ id: order.id, note: "x" }, adminCtx())).rejects.toThrow(
      "cannot edit on cancelled order",
    );
  });
});

describe("list, stats, dan pencarian varian", () => {
  it("filter channel, awaiting_fulfillment, dan sort total", async () => {
    const s = await setup();
    await s.checkout.execute(
      { ...s.buyer, userId: null, items: [{ sku: "KURSI-001-BLK", quantity: 1 }] },
      { actor: { kind: "guest", email: "b@e.com" }, requestId: "r" },
    );
    const so = await s.createManual.execute(manual(s, { shippingAmount: 1 }), adminCtx());

    const base = { page: 1, limit: 20 };
    const onlySales = await s.adminList.execute({ ...base, channel: "order_sales" });
    expect(onlySales.items.map((i) => i.id)).toEqual([so.id]);
    expect(onlySales.items[0]?.channel).toBe("order_sales");

    const awaiting = await s.adminList.execute({ ...base, status: "awaiting_fulfillment" });
    expect(awaiting.total).toBe(2);
    await s.updateStatus.execute({ id: so.id, status: "processing" }, adminCtx());
    await s.updateStatus.execute({ id: so.id, status: "cancelled" }, adminCtx());
    expect((await s.adminList.execute({ ...base, status: "awaiting_fulfillment" })).total).toBe(1);

    const byTotal = await s.adminList.execute({ ...base, sort: "total" });
    expect(byTotal.items[0]?.total ?? 0).toBeGreaterThanOrEqual(byTotal.items[1]?.total ?? 0);
  });

  it("stats: hitung per status, revenue hanya paid non-cancelled, rata-rata aman bagi nol", async () => {
    const s = await setup();
    expect(await s.stats.execute()).toMatchObject({ totalOrders: 0, averageOrderValue: 0 });
    const a = await s.createManual.execute(manual(s), adminCtx());
    await s.createManual.execute(
      manual(s, { items: [{ sku: "KURSI-001-BLK", quantity: 1 }] }),
      adminCtx(),
    );
    await s.updateStatus.execute({ id: a.id, status: "cancelled" }, adminCtx());
    expect(await s.stats.execute()).toEqual({
      totalRevenue: 750_000,
      totalOrders: 2,
      averageOrderValue: 375_000,
      awaitingFulfillment: 1,
      total: {
        allOrders: 2,
        awaitingFulfillment: 1,
        pending: 1,
        processing: 0,
        shipped: 0,
        completed: 0,
        cancelled: 1,
      },
    });
  });

  it("search varian: hanya varian visible produk published, dengan stok dan nama gabungan", async () => {
    const s = await setup();
    const rows = await s.searchVariants.execute({ search: "kursi" });
    expect(rows.map((r) => r.sku)).toEqual(["KURSI-001-BLK"]);
    expect(rows[0]).toMatchObject({
      name: "Kursi Gamma - Hitam",
      stock: 20,
      price: 750_000,
      imageUrl: null,
    });
    expect(await s.searchVariants.execute({ search: "tidak-ada" })).toEqual([]);
  });
});

describe("ekspor dan cetak", () => {
  it("validasi ids: kosong, lebih dari 50, tidak ditemukan", async () => {
    const s = await setup();
    await expect(s.invoices.execute({ ids: [] })).rejects.toThrow("ids must not be empty");
    await expect(
      s.shippingLabels.execute({ ids: Array.from({ length: 51 }, (_, i) => `id-${i}`) }),
    ).rejects.toThrow("maximum 50 ids per request");
    await expect(s.exportCsv.execute({ ids: ["nope"] })).rejects.toThrow("order not found");
  });

  it("CSV: kolom lama, baris per order sesuai urutan ids", async () => {
    const s = await setup();
    const a = await s.createManual.execute(
      manual(s, { shippingAmount: 5000, deliveryDate: "2026-12-12", deliveryTimeSlot: "morning" }),
      adminCtx(),
    );
    const b = await s.createManual.execute(manual(s), adminCtx());
    const csv = await s.exportCsv.execute({ ids: [b.id, a.id] });
    const [header, first, second] = csv.trim().split("\n");
    expect(header).toBe(
      "invoice_number,order_date,customer_name,customer_email,customer_phone,status,total_items,total_quantity,subtotal,shipping_cost,discount,total,shipping_address,shipping_city,shipping_province,shipping_zip_code,tracking_number,delivery_date,delivery_time_slot,delivery_notes",
    );
    expect(first?.startsWith("SO-202612-0002,")).toBe(true);
    expect(second).toContain("SO-202612-0001,");
    expect(second).toContain(",2026-12-12,morning,");
  });

  it("invoice: data perusahaan, item, dan alamat null untuk order tanpa alamat", async () => {
    const s = await setup();
    const order = await s.createManual.execute(manual(s, { shippingAmount: 5000 }), adminCtx());
    const [invoice] = await s.invoices.execute({ ids: [order.id] });
    expect(invoice).toMatchObject({
      invoiceNumber: "SO-202612-0001",
      company: { name: "Khena", zipCode: "40111" },
      shipping: null,
      total: 1_505_000,
    });
    expect(invoice?.items[0]).toEqual({
      sku: "KURSI-001-BLK",
      name: "Kursi Gamma - Hitam",
      quantity: 2,
      unitPrice: 750_000,
      lineTotal: 1_500_000,
    });
  });

  it("invoice: memuat catatan pengiriman, bukan catatan internal", async () => {
    const s = await setup();
    const order = await s.createManual.execute(
      manual(s, { note: "pelanggan sering menawar", deliveryNotes: "titip di satpam" }),
      adminCtx(),
    );
    const [invoice] = await s.invoices.execute({ ids: [order.id] });
    expect(invoice?.deliveryNotes).toBe("titip di satpam");
    expect(JSON.stringify(invoice)).not.toContain("pelanggan sering menawar");
  });

  it("label: total item dan total berat gram", async () => {
    const s = await setup();
    const order = await s.createManual.execute(manual(s), adminCtx());
    const [label] = await s.shippingLabels.execute({ ids: [order.id] });
    expect(label).toMatchObject({
      totalItems: 2,
      totalWeightGram: 12_000,
      sender: { name: "Khena" },
    });
  });
});
