import { describe, expect, it } from "bun:test";
import type { PermissionCode } from "@khena/shared";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

const BASE = "http://localhost/api/admin";

interface Json {
  data?: Record<string, unknown>;
  meta?: Record<string, unknown>;
  error?: { code: string; message: string };
}

function setup(permissions: PermissionCode[]) {
  const container = createTestContainer();
  const app = createApp(container);
  const admin = signInAdmin(container, permissions);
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
  const call = (method: string, path: string, body?: unknown, form = false) => {
    const headers = method === "GET" ? admin.read : { ...admin.write };
    if (form) delete (headers as Record<string, string>)["content-type"];
    return app.handle(
      new Request(`${BASE}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : form ? (body as FormData) : JSON.stringify(body),
      }),
    );
  };
  const json = async (method: string, path: string, body?: unknown) => {
    const res = await call(method, path, body);
    return { res, body: (await res.json()) as Json };
  };
  return { call, json };
}

describe("/api/admin/pos", () => {
  it("POST membuat transaksi POS (201), RBAC, validasi", async () => {
    const { json } = setup(["pos.create", "pos.read"]);
    const created = await json("POST", "/pos", {
      items: [{ sku: "KURSI-001-BLK", quantity: 1 }],
      paymentMethod: "debit",
    });
    expect(created.res.status).toBe(201);
    expect(created.body.data).toMatchObject({
      invoiceNumber: expect.stringMatching(/^POS-\d{6}-0001$/),
      total: 750_000,
      paymentMethod: "debit",
    });
    expect(
      (
        await json("POST", "/pos", {
          items: [{ sku: "KURSI-001-BLK", quantity: 1 }],
          paymentMethod: "x",
        })
      ).res.status,
    ).toBe(422);
    const search = await json("GET", "/pos/product-variants?search=kursi");
    expect(search.body.data?.[0]).toMatchObject({ sku: "KURSI-001-BLK", stock: 19 });

    const readOnly = setup(["pos.read"]);
    expect(
      (
        await readOnly.json("POST", "/pos", {
          items: [{ sku: "KURSI-001-BLK", quantity: 1 }],
          paymentMethod: "cash",
        })
      ).res.status,
    ).toBe(403);
    const none = setup(["pos.create"]);
    expect((await none.json("GET", "/pos/product-variants")).res.status).toBe(403);
  });
});

describe("/api/admin/deliveries", () => {
  it("stats, jadwal mingguan, dan overdue (permission delivery.read)", async () => {
    const { json } = setup(["delivery.read"]);
    expect((await json("GET", "/deliveries/stats")).body.data).toEqual({ thisWeek: 0, overdue: 0 });
    const week = await json("GET", "/deliveries?weekStart=2026-12-07");
    expect(week.res.status).toBe(200);
    expect(week.body.data).toHaveLength(7);
    expect(week.body.data?.[0]).toMatchObject({ date: "2026-12-07", dayName: "Monday" });
    expect((await json("GET", "/deliveries/overdue")).body.data).toHaveLength(0);
    expect((await json("GET", "/deliveries?weekStart=bukan-tanggal")).res.status).toBe(422);

    const denied = setup(["pos.read"]);
    expect((await denied.json("GET", "/deliveries/stats")).res.status).toBe(403);
  });
});

describe("/api/admin/marketplace", () => {
  const logBody = {
    marketplace: "Shopee",
    date: "2026-12-08",
    orderId: "SHP-1",
    buyerName: "Rina",
    items: [{ variantSku: "KURSI-001-BLK", quantity: 2, revenue: 1_400_000 }],
  };

  it("log (201), duplikat 409, sku tidak ada 404, list, stats, delete", async () => {
    const { json } = setup(["marketplace.create", "marketplace.read", "marketplace.delete"]);
    const created = await json("POST", "/marketplace/log", logBody);
    expect(created.res.status).toBe(201);
    expect(created.body.data).toMatchObject({ marketplace: "shopee", total: 1_400_000 });
    const id = created.body.data?.id as string;

    const dup = await json("POST", "/marketplace/log", logBody);
    expect(dup.res.status).toBe(409);
    expect(dup.body.error?.message).toBe("marketplace order already recorded");
    const missing = await json("POST", "/marketplace/log", {
      ...logBody,
      orderId: "SHP-2",
      items: [{ variantSku: "NOPE", quantity: 1, revenue: 1000 }],
    });
    expect(missing.res.status).toBe(404);
    expect(missing.body.error?.message).toBe("sku not found: NOPE");

    // Pencarian varian untuk form catat order: permission marketplace.create, bukan pos.read.
    const variants = await json("GET", "/marketplace/product-variants?search=kursi");
    expect(variants.res.status).toBe(200);
    expect(variants.body.data?.[0]).toMatchObject({ sku: "KURSI-001-BLK" });
    const readOnly = setup(["marketplace.read"]);
    expect((await readOnly.json("GET", "/marketplace/product-variants")).res.status).toBe(403);

    const list = await json("GET", "/marketplace/orders?marketplace=shopee");
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta).toMatchObject({ total: 1 });
    expect((await json("GET", "/marketplace/stats")).body.data).toMatchObject({
      totalRevenue: 1_400_000,
      totalOrders: 1,
    });

    const del = await json("DELETE", `/marketplace/orders/${id}`);
    expect(del.res.status).toBe(200);
    expect((await json("DELETE", `/marketplace/orders/${id}`)).res.status).toBe(404);
  });

  it("template mengembalikan CSV; import menerima multipart dan melaporkan hasil per baris", async () => {
    const { call, json } = setup(["marketplace.create", "marketplace.read"]);
    const template = await call("GET", "/marketplace/template");
    expect(template.headers.get("content-type")).toContain("text/csv");
    expect(await template.text()).toContain("marketplace,date,order_id");

    const form = new FormData();
    form.append(
      "file",
      new File(
        [
          "marketplace,date,order_id,buyer_name,variant_sku,quantity,revenue\n" +
            "shopee,2026-12-08,SHP-9,Ani,KURSI-001-BLK,1,700000\n" +
            "shopee,2026-12-08,SHP-10,Budi,NOPE,1,1000\n",
        ],
        "orders.csv",
        { type: "text/csv" },
      ),
    );
    const res = await call("POST", "/marketplace/import", form, true);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Json;
    expect(body.data).toMatchObject({ total: 2, successCount: 1, failedCount: 1 });
    expect(await json("GET", "/marketplace/stats")).toMatchObject({ res: { status: 200 } });
  });

  it("import CSV di atas 10 MB → 413 sebelum dibaca", async () => {
    const { call } = setup(["marketplace.create"]);
    const form = new FormData();
    form.append("file", new File([new Uint8Array(10 * 1024 * 1024 + 1)], "orders.csv"));
    expect((await call("POST", "/marketplace/import", form, true)).status).toBe(413);
  });

  it("RBAC: create/read/delete dipisah", async () => {
    const readOnly = setup(["marketplace.read"]);
    expect((await readOnly.json("POST", "/marketplace/log", logBody)).res.status).toBe(403);
    expect(
      (await readOnly.json("DELETE", `/marketplace/orders/${crypto.randomUUID()}`)).res.status,
    ).toBe(403);
    const createOnly = setup(["marketplace.create"]);
    expect((await createOnly.json("GET", "/marketplace/stats")).res.status).toBe(403);
  });
});
