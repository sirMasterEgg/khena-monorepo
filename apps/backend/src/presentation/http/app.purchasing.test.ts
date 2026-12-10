import { describe, expect, it } from "bun:test";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

const BASE = "http://localhost/api/admin";

interface Json {
  data?: Record<string, unknown>;
  meta?: Record<string, unknown>;
  error?: { code: string; message: string };
}

function setup() {
  const container = createTestContainer();
  const app = createApp(container);
  const admin = signInAdmin(container, [
    "supplier.create",
    "supplier.read",
    "supplier.update",
    "supplier.delete",
    "purchase_order.create",
    "purchase_order.read",
    "purchase_order.update",
    "purchase_order.delete",
  ]);
  const call = async (method: string, path: string, body?: unknown, headers = admin.write) => {
    const res = await app.handle(
      new Request(`${BASE}${path}`, {
        method,
        headers: method === "GET" ? admin.read : headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    return { res, body: (await res.json()) as Json };
  };
  return { container, app, admin, call };
}

describe("/api/admin/suppliers", () => {
  it("CRUD lengkap dengan envelope, paginasi, dan soft delete", async () => {
    const { call } = setup();
    const created = await call("POST", "/suppliers", {
      name: "CV Kayu Jati",
      email: "Sales@Kayu.ID",
      phone: "081234567890",
    });
    expect(created.res.status).toBe(201);
    expect(created.body.data).toMatchObject({ name: "CV Kayu Jati", email: "sales@kayu.id" });
    const id = created.body.data?.id as string;

    const dup = await call("POST", "/suppliers", { name: "cv kayu jati" });
    expect(dup.res.status).toBe(409);
    expect(dup.body.error?.code).toBe("CONFLICT");

    const list = await call("GET", "/suppliers?search=kayu");
    expect(list.body.meta).toMatchObject({ page: 1, limit: 20, total: 1, totalPages: 1 });

    const patched = await call("PATCH", `/suppliers/${id}`, { note: "prioritas", phone: null });
    expect(patched.body.data).toMatchObject({ note: "prioritas", phone: null });
    expect((await call("PATCH", `/suppliers/${id}`, {})).res.status).toBe(422);
    expect((await call("POST", "/suppliers", { name: "X", phone: "abc" })).res.status).toBe(422);

    expect((await call("DELETE", `/suppliers/${id}`)).body.data).toEqual({ id });
    expect((await call("GET", `/suppliers/${id}`)).res.status).toBe(404);
  });

  it("tanpa permission supplier.read → 403", async () => {
    const { container, app } = setup();
    const limited = signInAdmin(container, ["product.read"]);
    const res = await app.handle(new Request(`${BASE}/suppliers`, { headers: limited.read }));
    expect(res.status).toBe(403);
  });
});

describe("/api/admin/purchase-orders", () => {
  it("buat PO, terima (stok bertambah), PATCH kedua 400, hapus received 409, stats", async () => {
    const { container, call } = setup();
    const { access } = container.fakes;
    const product = access.products.seed({ categoryId: "c", name: "Kursi", baseSku: "K" });
    const variant = access.variants.seed({
      id: crypto.randomUUID(),
      productId: product.id,
      sku: "K-A",
    });
    const supplier = access.suppliers.seed({ id: crypto.randomUUID(), name: "CV A" });
    const created = await call("POST", "/purchase-orders", {
      supplierId: supplier.id,
      orderDate: "2026-12-05",
      products: [{ variantId: variant.id, quantity: 3, unitCost: 100 }],
    });
    expect(created.res.status).toBe(201);
    const id = created.body.data?.id as string;
    expect(created.body.data).toMatchObject({ invoiceNumber: "PO-202612-0001", totalAmount: 300 });

    const received = await call("PATCH", `/purchase-orders/${id}`, { status: "received" });
    expect(received.body.data).toMatchObject({ status: "received" });
    expect((await access.stock.balances([variant.id])).get(variant.id)).toBe(3);
    const again = await call("PATCH", `/purchase-orders/${id}`, { status: "received" });
    expect(again.res.status).toBe(400);
    expect((await call("DELETE", `/purchase-orders/${id}`)).res.status).toBe(409);
    expect((await call("GET", "/purchase-orders/stats")).body.data).toMatchObject({ onOrder: 0 });
    const empty = await call("POST", "/purchase-orders", {
      supplierId: supplier.id,
      orderDate: "2026-12-05",
      products: [],
    });
    expect(empty.res.status).toBe(422);
    const draft = await call("POST", "/purchase-orders/draft", {
      supplierId: supplier.id,
      orderDate: "2026-12-05",
    });
    expect(draft.res.status).toBe(201);
  });
});
