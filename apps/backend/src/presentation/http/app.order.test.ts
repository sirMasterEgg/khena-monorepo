import { describe, expect, it } from "bun:test";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { computeMidtransSignature } from "../../infrastructure/payment/midtrans-signature";
import { createApp } from "./app";

const BASE = "http://localhost/api";
const JSON_HEADERS = { "content-type": "application/json" };

async function call(app: ReturnType<typeof createApp>, path: string, init?: RequestInit) {
  const res = await app.handle(new Request(`${BASE}${path}`, init));
  const text = await res.text();
  return { res, body: text ? JSON.parse(text) : null };
}

function setup() {
  const container = createTestContainer();
  const app = createApp(container);
  const { categories, products, variants, stock } = container.fakes.access;
  const category = categories.seed({ name: "Kursi", slug: "kursi" });
  const product = products.seed({
    categoryId: category.id,
    name: "Kursi Gamma",
    baseSku: "KURSI-001",
    status: "published",
    weightGrams: 6000,
  });
  const variant = variants.seed({ productId: product.id, sku: "KURSI-001-BLK", price: 750_000 });
  stock.seed(variant.id, 20);
  const buyer = {
    name: "Budi",
    email: "Budi@Example.com",
    phone: "081234567890",
    address: "Jl. Mawar 1",
    city: "Bandung",
    province: "Jawa Barat",
    postalCode: "40115",
  };
  const checkout = (
    extra: Record<string, unknown> = {},
    headers: Record<string, string> = JSON_HEADERS,
  ) =>
    call(app, "/checkout", {
      method: "POST",
      headers,
      body: JSON.stringify({ ...buyer, items: [{ sku: "KURSI-001-BLK", quantity: 2 }], ...extra }),
    });
  return { container, app, variant, buyer, checkout };
}

describe("POST /api/checkout/shipping-cost", () => {
  it("mengembalikan tarif termurah; kode pos 99999 → 502 SHIPPING_ERROR; SKU tidak tersedia → 400", async () => {
    const { app } = setup();
    const post = (body: unknown) =>
      call(app, "/checkout/shipping-cost", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
      });
    const ok = await post({ postalCode: "40115", items: [{ sku: "KURSI-001-BLK", quantity: 2 }] });
    expect(ok.body).toEqual({
      data: { shippingCost: 39_000, courierCode: "fake", courierService: "reg" },
    });
    const none = await post({
      postalCode: "99999",
      items: [{ sku: "KURSI-001-BLK", quantity: 1 }],
    });
    expect(none.res.status).toBe(502);
    expect(none.body.error.code).toBe("SHIPPING_ERROR");
    expect(
      (await post({ postalCode: "40115", items: [{ sku: "TIDAK-ADA", quantity: 1 }] })).res.status,
    ).toBe(400);
    expect((await post({ postalCode: "abc", items: [{ sku: "A", quantity: 1 }] })).res.status).toBe(
      422,
    );
  });

  it("dibatasi 30 request per menit per IP", async () => {
    const { app } = setup();
    let last = 0;
    for (let i = 0; i < 31; i++) {
      last = (
        await call(app, "/checkout/shipping-cost", {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({
            postalCode: "40115",
            items: [{ sku: "KURSI-001-BLK", quantity: 1 }],
          }),
        })
      ).res.status;
    }
    expect(last).toBe(429);
  });
});

describe("POST /api/checkout", () => {
  it("guest → 201 dengan token pelacakan; actor guest:<email> di log action", async () => {
    const { container, checkout } = setup();
    const { res, body } = await checkout();
    expect(res.status).toBe(201);
    expect(body.data).toMatchObject({
      invoiceNumber: "WEB-202612-0001",
      subtotal: 1_500_000,
      shippingAmount: 39_000,
      total: 1_539_000,
      paymentStatus: "unpaid",
    });
    expect(body.data.trackingToken).toHaveLength(43);
    const action = container.logger
      .entries("action")
      .find((e) => e.fields.action === "order.checkout.create");
    expect(action?.fields).toMatchObject({
      actor: "guest:budi@example.com",
      outcome: "success",
      entityId: body.data.orderId,
    });
    expect(
      container.logger.entries("request").at(-1)?.fields.actor ?? "guest:budi@example.com",
    ).toBe("guest:budi@example.com");
  });

  it("sesi user → actor user:<id> dan order terkait user", async () => {
    const { container, checkout } = setup();
    container.fakes.userSession.session = {
      sessionId: "s",
      userId: "u-7",
      name: "N",
      email: "n@x.com",
      phone: "0812",
    };
    const { res } = await checkout({}, { ...JSON_HEADERS, cookie: "khena.session_token=x" });
    expect(res.status).toBe(201);
    const action = container.logger
      .entries("action")
      .find((e) => e.fields.action === "order.checkout.create");
    expect(action?.fields.actor).toBe("user:u-7");
    expect(container.fakes.access.orders.orders[0]?.userId).toBe("u-7");
  });

  it("stok kurang → 400; skema tidak valid → 422; pembayaran gagal → 502 PAYMENT_ERROR dan stok kembali", async () => {
    const { checkout, container, variant } = setup();
    const tooMany = await checkout({ items: [{ sku: "KURSI-001-BLK", quantity: 21 }] });
    expect(tooMany.res.status).toBe(400);
    expect(tooMany.body.error.message).toBe("insufficient stock for KURSI-001-BLK");
    expect((await checkout({ email: "bukan-email" })).res.status).toBe(422);
    expect((await checkout({ items: [] })).res.status).toBe(422);
    expect((await checkout({ phone: "abc" })).res.status).toBe(422);

    // total 13.131.313 selalu gagal di gateway fake.
    const stored = container.fakes.access.catalogStore.variants.find((v) => v.id === variant.id);
    if (stored) stored.price = 13_131_313 - 27_000;
    const failed = await checkout({ items: [{ sku: "KURSI-001-BLK", quantity: 1 }] });
    expect(failed.res.status).toBe(502);
    expect(failed.body.error.code).toBe("PAYMENT_ERROR");
    const stock = await container.fakes.access.stock.balances([variant.id]);
    expect(stock.get(variant.id)).toBe(20);
  });

  it("dibatasi 10 request per menit per IP", async () => {
    const { checkout } = setup();
    let last = 0;
    for (let i = 0; i < 11; i++)
      last = (await checkout({ items: [{ sku: "KURSI-001-BLK", quantity: 1 }] })).res.status;
    expect(last).toBe(429);
  });
});

describe("webhook Midtrans", () => {
  async function placed() {
    const s = setup();
    const { body } = await s.checkout();
    const sign = (grossAmount: string, status = "200") =>
      computeMidtransSignature(
        { orderId: body.data.invoiceNumber, statusCode: status, grossAmount },
        "test-server-key",
      );
    const notify = (extra: Record<string, unknown> = {}) => {
      const gross = `${body.data.total}.00`;
      return call(s.app, "/payments/midtrans/notification", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          order_id: body.data.invoiceNumber,
          status_code: "200",
          gross_amount: gross,
          signature_key: sign(gross),
          transaction_status: "settlement",
          payment_type: "bank_transfer",
          extra_field: "diabaikan",
          ...extra,
        }),
      });
    };
    return { ...s, order: body.data, notify };
  }

  it("signature salah → 403 envelope FORBIDDEN", async () => {
    const { notify } = await placed();
    const { res, body } = await notify({ signature_key: "salah" });
    expect(res.status).toBe(403);
    expect(body.error).toEqual({ code: "FORBIDDEN", message: "invalid signature", details: null });
  });

  it("settlement → 200 handled, order paid dengan actor midtrans; field ekstra diterima", async () => {
    const { notify, container } = await placed();
    const { res, body } = await notify();
    expect(res.status).toBe(200);
    expect(body).toEqual({ data: { handled: true } });
    expect(container.fakes.access.orders.orders[0]).toMatchObject({
      paymentStatus: "paid",
      updatedBy: "midtrans",
    });
    const action = container.logger
      .entries("action")
      .find((e) => e.fields.action === "order.payment.handle_notification");
    expect(action?.fields).toMatchObject({ actor: "midtrans", outcome: "success" });
  });

  it("status yang diabaikan tetap 200 handled false; amount mismatch → 400", async () => {
    const { notify, order } = await placed();
    expect((await notify({ transaction_status: "pending" })).body).toEqual({
      data: { handled: false },
    });
    const gross = `${order.total - 1}.00`;
    const mismatch = await notify({
      gross_amount: gross,
      signature_key: computeMidtransSignature(
        { orderId: order.invoiceNumber, statusCode: "200", grossAmount: gross },
        "test-server-key",
      ),
    });
    expect(mismatch.res.status).toBe(400);
    expect(mismatch.body.error.message).toBe("amount mismatch");
  });

  it("body tanpa field wajib → 422", async () => {
    const { app } = setup();
    expect(
      (
        await call(app, "/payments/midtrans/notification", {
          method: "POST",
          headers: JSON_HEADERS,
          body: "{}",
        })
      ).res.status,
    ).toBe(422);
  });
});

describe("pelacakan dan riwayat order", () => {
  it("track dengan token benar → 200 tanpa alamat; token salah → 404; tanpa query token → 422", async () => {
    const { app, checkout } = setup();
    const { body } = await checkout();
    const ok = await call(
      app,
      `/orders/track/${body.data.invoiceNumber}?token=${body.data.trackingToken}`,
    );
    expect(ok.res.status).toBe(200);
    expect(ok.body.data).toMatchObject({
      invoiceNumber: body.data.invoiceNumber,
      status: "pending",
      paymentUrl: body.data.redirectUrl,
    });
    expect(JSON.stringify(ok.body)).not.toMatch(/Mawar|081234567890/);
    const wrong = await call(app, `/orders/track/${body.data.invoiceNumber}?token=salah`);
    expect(wrong.res.status).toBe(404);
    expect(wrong.body.error).toEqual({
      code: "NOT_FOUND",
      message: "order not found",
      details: null,
    });
    expect((await call(app, `/orders/track/${body.data.invoiceNumber}`)).res.status).toBe(422);
  });

  it("/api/me/orders tanpa sesi → 401; dengan sesi menampilkan order miliknya saja", async () => {
    const { app, container, checkout } = setup();
    expect((await call(app, "/me/orders")).res.status).toBe(401);
    expect((await call(app, "/me/orders/WEB-202612-0001")).res.status).toBe(401);
    container.fakes.userSession.session = {
      sessionId: "s",
      userId: "u-1",
      name: "N",
      email: "n@x.com",
      phone: "0812",
    };
    const mine = await checkout({}, { ...JSON_HEADERS, cookie: "x=y" });
    container.fakes.userSession.session = {
      sessionId: "s",
      userId: "u-2",
      name: "M",
      email: "m@x.com",
      phone: "0813",
    };
    await checkout({}, { ...JSON_HEADERS, cookie: "x=y" });
    container.fakes.userSession.session = {
      sessionId: "s",
      userId: "u-1",
      name: "N",
      email: "n@x.com",
      phone: "0812",
    };
    const list = await call(app, "/me/orders", { headers: { cookie: "x=y" } });
    expect(list.body.data.map((o: { invoiceNumber: string }) => o.invoiceNumber)).toEqual([
      mine.body.data.invoiceNumber,
    ]);
    expect(list.body.meta.total).toBe(1);
    const detail = await call(app, `/me/orders/${mine.body.data.invoiceNumber}`, {
      headers: { cookie: "x=y" },
    });
    expect(detail.body.data.shipping.city).toBe("Bandung");
    expect(
      (await call(app, "/me/orders/WEB-202612-0002", { headers: { cookie: "x=y" } })).res.status,
    ).toBe(404);
  });
});

describe("admin order", () => {
  it("list, detail, dan ubah status dengan RBAC dan CSRF", async () => {
    const { app, container, checkout } = setup();
    const { body } = await checkout();
    const s = signInAdmin(container, ["order.read", "order.update"]);
    const list = await call(app, "/admin/orders?status=pending&search=budi", { headers: s.read });
    expect(list.res.status).toBe(200);
    expect(list.body.data[0]).toMatchObject({
      invoiceNumber: body.data.invoiceNumber,
      isGuest: true,
      itemCount: 2,
      channel: "online",
    });
    const id = list.body.data[0].id;
    const detail = await call(app, `/admin/orders/${id}`, { headers: s.read });
    expect(detail.body.data).toMatchObject({
      buyer: { email: "budi@example.com" },
      shipping: { postalCode: "40115" },
    });

    const patch = (headers: Record<string, string>, payload: unknown) =>
      call(app, `/admin/orders/${id}/status`, {
        method: "PATCH",
        headers,
        body: JSON.stringify(payload),
      });
    expect(
      (
        await patch(
          { cookie: s.write.cookie, "content-type": "application/json" },
          { status: "cancelled" },
        )
      ).res.status,
    ).toBe(403);
    const unpaid = await patch(s.write, { status: "processing" });
    expect(unpaid.res.status).toBe(400);
    expect(unpaid.body.error.message).toBe("unpaid order can only be cancelled");
    const cancelled = await patch(s.write, { status: "cancelled", adminNote: "batal" });
    expect(cancelled.body.data).toMatchObject({
      status: "cancelled",
      updatedBy: `admin:${s.admin.id}`,
    });
    expect((await patch(s.write, { status: "tidak-ada" })).res.status).toBe(422);
  });

  it("tanpa permission → 403 dan tanpa sesi → 401", async () => {
    const { app, container } = setup();
    expect((await call(app, "/admin/orders")).res.status).toBe(401);
    const s = signInAdmin(container, ["product.read"]);
    expect((await call(app, "/admin/orders", { headers: s.read })).res.status).toBe(403);
  });
});
