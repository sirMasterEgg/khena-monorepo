import { describe, expect, it } from "bun:test";
import { setupOrders } from "../../../tests/helpers/order-setup";
import {
  BusinessRuleError,
  PaymentProviderError,
  ShippingProviderError,
} from "../../domain/shared/errors";

const guestCtx = (email = "budi@example.com") => ({
  actor: { kind: "guest" as const, email },
  requestId: "req-12345678",
});
const item = (sku: string, quantity: number) => ({ sku, quantity });
/** Pengiriman email tidak di-await: beri giliran `.catch`-nya berjalan. */
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("CheckoutUseCase", () => {
  it("sukses: order pending/unpaid, stok berkurang, total benar, actor guest, token plaintext sekali", async () => {
    const s = await setupOrders();
    const result = await s.checkout.execute(
      { ...s.buyer, userId: null, items: [item("KURSI-001-BLK", 2)] },
      guestCtx("Budi@Example.com"),
    );

    // 2 × 6000 g = 12 kg → ongkir fake 15.000 + 12 × 2.000 = 39.000
    expect(result).toMatchObject({
      invoiceNumber: "WEB-202612-0001",
      subtotal: 1_500_000,
      shippingAmount: 39_000,
      total: 1_539_000,
      paymentStatus: "unpaid",
    });
    expect(result.redirectUrl).toBe(
      "http://localhost:3100/checkout/selesai?order_id=WEB-202612-0001&fake=1",
    );
    expect(result.paymentExpiresAt).toBe("2026-12-10T10:00:00.000Z");
    expect(result.trackingToken).toMatch(/^[A-Za-z0-9_-]{43}$/);

    expect(await s.stockOf(s.kursiBlk.id)).toBe(18);
    const [order] = s.orders.orders;
    expect(order).toMatchObject({
      status: "pending",
      paymentStatus: "unpaid",
      userId: null,
      buyerEmail: "budi@example.com",
      shippingPostalCode: "40115",
      createdBy: "guest:budi@example.com",
      paymentToken: "fake-WEB-202612-0001",
      paymentUrl: result.redirectUrl,
      courierCode: "fake",
    });
    expect(order?.trackingTokenHash).toBe(s.tokens.hash(result.trackingToken));
    expect(JSON.stringify(order)).not.toContain(result.trackingToken);
    expect(order?.items[0]).toMatchObject({
      sku: "KURSI-001-BLK",
      productName: "Kursi Gamma",
      colorName: "Hitam",
      unitPrice: 750_000,
      quantity: 2,
      lineTotal: 1_500_000,
    });
    const movement = s.store.movements.at(-1);
    expect(movement).toMatchObject({
      quantity: -2,
      reason: "order",
      referenceId: order?.id,
      createdBy: "guest:budi@example.com",
    });
  });

  it("user login: userId tersimpan dan actor user", async () => {
    const s = await setupOrders();
    await s.checkout.execute(
      { ...s.buyer, userId: "u-1", items: [item("KURSI-001-BLK", 1)] },
      { actor: { kind: "user", id: "u-1" }, requestId: "r" },
    );
    expect(s.orders.orders[0]).toMatchObject({ userId: "u-1", createdBy: "user:u-1" });
  });

  it("item Midtrans memuat baris ongkir dan jumlah price × qty = total", async () => {
    const s = await setupOrders();
    await s.checkout.execute(
      { ...s.buyer, userId: null, items: [item("KURSI-001-BLK", 2)] },
      guestCtx(),
    );
    const [request] = s.gateway.requests;
    expect(request?.items).toEqual([
      { id: "KURSI-001-BLK", name: "Kursi Gamma - Hitam", price: 750_000, quantity: 2 },
      { id: "SHIPPING", name: "Ongkos kirim", price: 39_000, quantity: 1 },
    ]);
    expect(request?.items.reduce((sum, i) => sum + i.price * i.quantity, 0)).toBe(
      request?.grossAmount ?? -1,
    );
    expect(request).toMatchObject({
      invoiceNumber: "WEB-202612-0001",
      expiryHours: 24,
      customer: { email: "budi@example.com" },
    });
  });

  it("nomor invoice berurutan dan reset per bulan (UTC)", async () => {
    const s = await setupOrders();
    const run = () =>
      s.checkout.execute(
        { ...s.buyer, userId: null, items: [item("KURSI-001-BLK", 1)] },
        guestCtx(),
      );
    expect((await run()).invoiceNumber).toBe("WEB-202612-0001");
    expect((await run()).invoiceNumber).toBe("WEB-202612-0002");
    s.clock.advance(30 * 24 * 60 * 60 * 1000);
    expect((await run()).invoiceNumber).toBe("WEB-202701-0001");
  });

  it("SKU tidak tersedia (hidden, tidak ada) → 400 product not available, tanpa order", async () => {
    const s = await setupOrders();
    for (const sku of ["KURSI-001-OAK", "TIDAK-ADA"]) {
      const error = await s.checkout
        .execute({ ...s.buyer, userId: null, items: [item(sku, 1)] }, guestCtx())
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(BusinessRuleError);
      expect((error as Error).message).toBe(`product not available: ${sku}`);
    }
    expect(s.orders.orders).toHaveLength(0);
  });

  it("stok kurang di pemeriksaan awal → insufficient stock, tanpa order dan tanpa memanggil layanan luar", async () => {
    const s = await setupOrders();
    const error = await s.checkout
      .execute({ ...s.buyer, userId: null, items: [item("KURSI-001-BLK", 21)] }, guestCtx())
      .catch((e: unknown) => e);
    expect((error as Error).message).toBe("insufficient stock for KURSI-001-BLK");
    const soldOut = await s.checkout
      .execute({ ...s.buyer, userId: null, items: [item("SOFA-001-WHT", 1)] }, guestCtx())
      .catch((e: unknown) => e);
    expect((soldOut as Error).message).toBe("insufficient stock for SOFA-001-WHT");
    expect(s.orders.orders).toHaveLength(0);
    expect(s.gateway.requests).toHaveLength(0);
    expect(s.mailer.sent).toHaveLength(0);
  });

  it("stok berubah di antara pemeriksaan awal dan transaksi → rollback-able error di langkah 5", async () => {
    const s = await setupOrders();
    const original = s.access.stock.balances.bind(s.access.stock);
    let calls = 0;
    s.access.stock.balances = async (ids: string[]) => {
      calls += 1;
      const result = await original(ids);
      if (calls === 2) for (const id of ids) result.set(id, 0); // orang lain sudah membeli
      return result;
    };
    const error = await s.checkout
      .execute({ ...s.buyer, userId: null, items: [item("KURSI-001-BLK", 1)] }, guestCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("insufficient stock for KURSI-001-BLK");
    expect(s.orders.orders).toHaveLength(0);
    expect(s.gateway.requests).toHaveLength(0);
    expect(s.access.variants.lockCalls.at(-1)).toEqual([s.kursiBlk.id]);
    expect(s.mailer.sent).toHaveLength(0);
  });

  it("ongkir gagal → 502 SHIPPING_ERROR dan tidak ada order", async () => {
    const s = await setupOrders();
    const error = await s.checkout
      .execute(
        { ...s.buyer, postalCode: "99999", userId: null, items: [item("KURSI-001-BLK", 1)] },
        guestCtx(),
      )
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ShippingProviderError);
    expect(s.orders.orders).toHaveLength(0);
    expect(await s.stockOf(s.kursiBlk.id)).toBe(20);
    expect(s.mailer.sent).toHaveLength(0);
  });

  it("pembayaran gagal → order cancelled/failed, stok kembali, error PaymentProviderError", async () => {
    const s = await setupOrders();
    // Jumlah ajaib 13.131.313 selalu gagal di gateway fake: 1 kursi (6 kg) → ongkir 15.000 + 6 × 2.000 = 27.000.
    const variant = s.store.variants.find((v) => v.id === s.kursiBlk.id);
    if (!variant) throw new Error("fixture");
    variant.price = 13_131_313 - 27_000;
    const error = await s.checkout
      .execute({ ...s.buyer, userId: null, items: [item("KURSI-001-BLK", 1)] }, guestCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PaymentProviderError);
    const [order] = s.orders.orders;
    expect(order).toMatchObject({
      status: "cancelled",
      paymentStatus: "failed",
      cancelReason: "payment creation failed",
      paymentToken: null,
    });
    expect(order?.cancelledAt).toBeInstanceOf(Date);
    expect(await s.stockOf(s.kursiBlk.id)).toBe(20);
    expect(s.store.movements.slice(-2).map((m) => [m.reason, m.quantity])).toEqual([
      ["order", -1],
      ["order_cancel", 1],
    ]);
    expect(s.mailer.sent).toHaveLength(0);
  });

  it("guest sukses: satu email konfirmasi berisi tautan lacak dan tautan bayar", async () => {
    const s = await setupOrders();
    const result = await s.checkout.execute(
      { ...s.buyer, userId: null, items: [item("KURSI-001-BLK", 1)] },
      guestCtx(),
    );

    expect(s.mailer.sent).toHaveLength(1);
    const [mail] = s.mailer.sent;
    expect(mail?.to).toBe("budi@example.com");
    expect(mail?.subject).toContain(result.invoiceNumber);
    expect(mail?.text).toContain(
      `http://localhost:3100/account/orders/WEB-202612-0001?token=${result.trackingToken}`,
    );
    expect(mail?.text).toContain(result.redirectUrl);
  });

  it("user login sukses: satu email ke email pembeli dari input", async () => {
    const s = await setupOrders();
    await s.checkout.execute(
      {
        ...s.buyer,
        email: "Penerima@Example.com",
        userId: "u-1",
        items: [item("KURSI-001-BLK", 1)],
      },
      { actor: { kind: "user", id: "u-1" }, requestId: "r" },
    );
    expect(s.mailer.sent.map((mail) => mail.to)).toEqual(["penerima@example.com"]);
  });

  it("email gagal: checkout tetap sukses, order tidak dibatalkan, log tanpa data rahasia", async () => {
    const s = await setupOrders();
    s.mailer.failWith = Object.assign(new Error("boom"), { provider: "resend", status: 500 });

    const result = await s.checkout.execute(
      { ...s.buyer, userId: null, items: [item("KURSI-001-BLK", 1)] },
      guestCtx(),
    );
    await flush();

    expect(result.invoiceNumber).toBe("WEB-202612-0001");
    const [order] = s.orders.orders;
    expect(order?.status).toBe("pending");
    expect(s.logger.logged.filter((entry) => entry.level === "error")).toEqual([
      {
        level: "error",
        fields: {
          type: "system",
          event: "mail.send_failed",
          mail: "order_confirmation",
          entityId: order?.id,
          requestId: "req-12345678",
          errorName: "Error",
          provider: "resend",
          status: 500,
        },
        message: "order confirmation email failed",
      },
    ]);
    const logs = JSON.stringify(s.logger.logged);
    for (const secret of [result.trackingToken, "budi@example.com", "?token=", "boom"]) {
      expect(logs).not.toContain(secret);
    }
  });

  it("validasi: kode pos, item dobel, jumlah tidak valid", async () => {
    const s = await setupOrders();
    const run = (overrides: Record<string, unknown>) =>
      s.checkout.execute(
        { ...s.buyer, userId: null, items: [item("KURSI-001-BLK", 1)], ...overrides },
        guestCtx(),
      );
    await expect(run({ postalCode: "4011" })).rejects.toThrow("invalid postal code");
    await expect(
      run({ items: [item("KURSI-001-BLK", 1), item("KURSI-001-BLK", 2)] }),
    ).rejects.toThrow("duplicate item");
    await expect(run({ items: [item("KURSI-001-BLK", 0)] })).rejects.toThrow("invalid quantity");
    await expect(run({ items: [] })).rejects.toThrow("invalid quantity");
  });
});

describe("CalculateShippingUseCase", () => {
  it("mengembalikan tarif termurah tanpa memeriksa stok", async () => {
    const s = await setupOrders();
    expect(
      await s.quote.execute({ postalCode: "40115", items: [item("KURSI-001-BLK", 2)] }),
    ).toEqual({ shippingCost: 39_000, courierCode: "fake", courierService: "reg" });
    expect(
      (await s.quote.execute({ postalCode: "40115", items: [item("SOFA-001-WHT", 99)] }))
        .shippingCost,
    ).toBeGreaterThan(0);
  });

  it("menolak SKU tidak tersedia, kode pos salah, dan tujuan tanpa tarif", async () => {
    const s = await setupOrders();
    await expect(
      s.quote.execute({ postalCode: "40115", items: [item("KURSI-001-OAK", 1)] }),
    ).rejects.toThrow("product not available: KURSI-001-OAK");
    await expect(
      s.quote.execute({ postalCode: "abc", items: [item("KURSI-001-BLK", 1)] }),
    ).rejects.toThrow("invalid postal code");
    await expect(
      s.quote.execute({ postalCode: "99999", items: [item("KURSI-001-BLK", 1)] }),
    ).rejects.toBeInstanceOf(ShippingProviderError);
  });
});
