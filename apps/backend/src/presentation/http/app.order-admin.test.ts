import { describe, expect, it } from "bun:test";
import type { PermissionCode } from "@khena/shared";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

const BASE = "http://localhost/api/admin";

interface Json {
  data?: Record<string, unknown> & unknown[];
  meta?: Record<string, unknown>;
  error?: { code: string; message: string };
}

function setup(permissions: PermissionCode[] = ["order.create", "order.read", "order.update"]) {
  const container = createTestContainer();
  const app = createApp(container);
  const admin = signInAdmin(container, permissions);
  const { categories, products, variants, stock, customers } = container.fakes.access;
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
  const customer = customers.seed({
    id: crypto.randomUUID(),
    name: "Sari",
    email: "sari@example.com",
    phone: "0811",
  });
  const call = (method: string, path: string, body?: unknown, headers?: Record<string, string>) =>
    app.handle(
      new Request(`${BASE}${path}`, {
        method,
        headers: headers ?? (method === "GET" ? admin.read : admin.write),
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
  const json = async (method: string, path: string, body?: unknown) => {
    const res = await call(method, path, body);
    return { res, body: (await res.json()) as Json };
  };
  return { container, app, admin, call, json, customer, variant };
}

const orderBody = (customerId: string) => ({
  customerId,
  orderDate: "2026-12-09",
  items: [{ sku: "KURSI-001-BLK", quantity: 2 }],
  paymentMethod: "cash",
  shippingAmount: 10_000,
});

describe("/api/admin/orders (order sales)", () => {
  it("POST membuat order sales (201), GET detail dan list memuat channel", async () => {
    const { json, customer } = setup();
    const created = await json("POST", "/orders", orderBody(customer.id));
    expect(created.res.status).toBe(201);
    expect(created.body.data).toMatchObject({
      channel: "order_sales",
      invoiceNumber: expect.stringMatching(/^SO-\d{6}-0001$/),
      total: 1_510_000,
    });
    const id = created.body.data?.id as string;
    const list = await json(
      "GET",
      "/orders?channel=order_sales&status=awaiting_fulfillment&sort=total",
    );
    expect(list.body.data).toHaveLength(1);
    expect((await json("GET", `/orders/${id}`)).res.status).toBe(200);
    expect((await json("GET", "/orders?channel=pos")).body.data).toHaveLength(0);
  });

  it("validasi body 422, customer tidak ada 404, stok kurang 400", async () => {
    const { json, customer } = setup();
    expect(
      (await json("POST", "/orders", { ...orderBody(customer.id), paymentMethod: "bitcoin" })).res
        .status,
    ).toBe(422);
    expect((await json("POST", "/orders", orderBody(crypto.randomUUID()))).res.status).toBe(404);
    const short = await json("POST", "/orders", {
      ...orderBody(customer.id),
      items: [{ sku: "KURSI-001-BLK", quantity: 21 }],
    });
    expect(short.res.status).toBe(400);
    expect(short.body.error?.message).toBe("insufficient stock for KURSI-001-BLK");
  });

  it("RBAC: tanpa order.create ditolak 403; tanpa order.read ditolak untuk stats", async () => {
    const { json, customer } = setup(["order.read"]);
    expect((await json("POST", "/orders", orderBody(customer.id))).res.status).toBe(403);
    const none = setup(["order.create"]);
    expect((await none.json("GET", "/orders/stats")).res.status).toBe(403);
  });

  it("stats, mark-as-packed, dan update details", async () => {
    const { json, customer } = setup();
    const created = await json("POST", "/orders", orderBody(customer.id));
    const order = created.body.data as unknown as { id: string; items: { id: string }[] };
    const stats = await json("GET", "/orders/stats");
    expect(stats.body.data).toMatchObject({ totalOrders: 1, awaitingFulfillment: 1 });

    const packed = await json("PATCH", `/orders/${order.id}/mark-as-packed`, {
      itemId: order.items[0]?.id,
      isPacked: true,
    });
    expect(packed.body.data).toMatchObject({ items: [{ isPacked: true }] });
    const missing = await json("PATCH", `/orders/${order.id}/mark-as-packed`, {
      itemId: crypto.randomUUID(),
      isPacked: true,
    });
    expect(missing.res.status).toBe(404);

    const details = await json("PATCH", `/orders/${order.id}`, {
      deliveryDate: "2026-12-20",
      deliveryTimeSlot: "afternoon",
      note: "bel pagar",
    });
    expect(details.body.data).toMatchObject({
      deliveryDate: "2026-12-20",
      deliveryTimeSlot: "afternoon",
      note: "bel pagar",
    });
  });

  it("/bulk mengembalikan CSV (bukan envelope), /invoice dan /shipping-label memakai envelope", async () => {
    const { json, call, customer } = setup();
    const created = await json("POST", "/orders", orderBody(customer.id));
    const id = created.body.data?.id as string;

    const csv = await call("GET", `/orders/bulk?ids=${id}`);
    expect(csv.status).toBe(200);
    expect(csv.headers.get("content-type")).toContain("text/csv");
    expect(await csv.text()).toContain("invoice_number,order_date");

    const invoice = await json("GET", `/orders/invoice?ids=${id}`);
    expect(invoice.body.data?.[0]).toMatchObject({ company: { name: "Khena" }, total: 1_510_000 });
    const label = await json("GET", `/orders/shipping-label?ids=${id}`);
    expect(label.body.data?.[0]).toMatchObject({ totalItems: 2, totalWeightGram: 12_000 });

    const empty = await json("GET", "/orders/invoice?ids=");
    expect(empty.res.status).toBe(400);
    expect(empty.body.error?.message).toBe("ids must not be empty");
    const many = await json(
      "GET",
      `/orders/invoice?ids=${Array.from({ length: 51 }, () => crypto.randomUUID()).join(",")}`,
    );
    expect(many.body.error?.message).toBe("maximum 50 ids per request");
    const unknown = await json("GET", `/orders/bulk?ids=${crypto.randomUUID()}`);
    expect(unknown.res.status).toBe(404);
  });

  it("shipping-cost dan product-variants (permission order.create)", async () => {
    const { json } = setup();
    const quote = await json("GET", "/orders/shipping-cost?postalCode=40115&items=KURSI-001-BLK:2");
    expect(quote.body.data).toMatchObject({ shippingCost: 39_000, courierCode: "fake" });
    expect(
      (await json("GET", "/orders/shipping-cost?postalCode=40115&items=salah")).res.status,
    ).toBe(400);

    const variants = await json("GET", "/orders/product-variants?search=kursi");
    expect(variants.body.data?.[0]).toMatchObject({
      sku: "KURSI-001-BLK",
      stock: 20,
      price: 750_000,
    });

    const readOnly = setup(["order.read"]);
    expect((await readOnly.json("GET", "/orders/product-variants")).res.status).toBe(403);
  });
});
