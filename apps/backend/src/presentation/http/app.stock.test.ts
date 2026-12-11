import { describe, expect, it } from "bun:test";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

const BASE = "http://localhost/api/admin/stocks";

function setup() {
  const container = createTestContainer();
  const app = createApp(container);
  const { categories, products, variants, stock } = container.fakes.access;
  const category = categories.seed({ name: "Kursi", slug: "kursi" });
  const product = products.seed({
    categoryId: category.id,
    name: "Kursi Gamma",
    baseSku: "KRS",
    minStockAlert: 5,
  });
  const a = variants.seed({ productId: product.id, sku: "KRS-A" });
  const b = variants.seed({ productId: product.id, sku: "KRS-B" });
  const c = variants.seed({ productId: product.id, sku: "KRS-C" });
  stock.seed(a.id, 3); // running low
  stock.seed(b.id, 50); // aman
  void c; // stok 0 -> out of stock
  const admin = signInAdmin(container, ["stock.read", "stock.create"]);
  return { app, container, admin };
}

describe("/api/admin/stocks", () => {
  it("POST /adjustments: increase sukses (201), decrease melebihi stok 400, SKU tidak ada 404", async () => {
    const { app, admin } = setup();
    const post = (body: unknown) =>
      app.handle(
        new Request(`${BASE}/adjustments`, {
          method: "POST",
          headers: admin.write,
          body: JSON.stringify(body),
        }),
      );
    const ok = await post({ sku: "KRS-A", adjustmentType: "increase", quantity: 2, reason: "x" });
    expect(ok.status).toBe(201);
    expect(((await ok.json()) as { data: unknown }).data).toMatchObject({
      sku: "KRS-A",
      stockBefore: 3,
      stockAfter: 5,
      reason: "x",
    });

    const tooMuch = await post({ sku: "KRS-A", adjustmentType: "decrease", quantity: 99 });
    expect(tooMuch.status).toBe(400);
    expect(((await tooMuch.json()) as { error: { message: string } }).error.message).toBe(
      "insufficient stock for KRS-A",
    );
    expect((await post({ sku: "NOPE", adjustmentType: "increase", quantity: 1 })).status).toBe(404);
    expect((await post({ sku: "KRS-A", adjustmentType: "increase", quantity: 0 })).status).toBe(
      422,
    );
  });

  it("GET /adjustments/activity mengirim string actor dan nama pelakunya", async () => {
    const { app, admin } = setup();
    await app.handle(
      new Request(`${BASE}/adjustments`, {
        method: "POST",
        headers: admin.write,
        body: JSON.stringify({ sku: "KRS-A", adjustmentType: "increase", quantity: 1 }),
      }),
    );
    const response = await app.handle(
      new Request(`${BASE}/adjustments/activity?source=ADJUSTMENT`, { headers: admin.read }),
    );
    expect(((await response.json()) as { data: unknown[] }).data).toMatchObject([
      { by: `admin:${admin.admin.id}`, byName: "Admin Uji" },
    ]);
  });

  it("POST /bulk-adjustments menerima multipart CSV dan mengembalikan hasil per baris", async () => {
    const { app, admin } = setup();
    const { "content-type": _json, ...headers } = admin.write;
    const form = new FormData();
    form.set(
      "file",
      new File(["sku,adjustment_type,quantity,reason\nKRS-B,out,10,Rusak\nNOPE,in,1,x"], "a.csv"),
    );
    const res = await app.handle(
      new Request(`${BASE}/bulk-adjustments`, { method: "POST", headers, body: form }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { successCount: number; failedCount: number } };
    expect(body.data).toMatchObject({ total: 2, successCount: 1, failedCount: 1 });
  });

  it("GET /bulk-adjustments/example mengirim file CSV (bukan envelope)", async () => {
    const { app, admin } = setup();
    const res = await app.handle(
      new Request(`${BASE}/bulk-adjustments/example`, { headers: admin.read }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toContain("stock-adjustments-example.csv");
    expect((await res.text()).split("\n")[0]).toBe("sku,adjustment_type,quantity,reason");
  });

  it("GET reorder-list membedakan OUT_OF_STOCK dan RUNNING_LOW, activity dan sku status", async () => {
    const { app, admin } = setup();
    const get = async (path: string) => {
      const res = await app.handle(new Request(`${BASE}${path}`, { headers: admin.read }));
      return { status: res.status, body: (await res.json()) as { data: unknown; meta?: unknown } };
    };
    const all = await get("/reorder-list");
    expect(
      (all.body.data as { sku: string; status: string }[]).map((r) => [r.sku, r.status]),
    ).toEqual([
      ["KRS-C", "OUT_OF_STOCK"],
      ["KRS-A", "RUNNING_LOW"],
    ]);
    expect(all.body.meta).toMatchObject({ total: 2, totalPages: 1 });
    expect(
      ((await get("/reorder-list?status=RUNNING_LOW")).body.data as { sku: string }[]).map(
        (r) => r.sku,
      ),
    ).toEqual(["KRS-A"]);
    expect(
      ((await get("/reorder-list?status=OUT_OF_STOCK")).body.data as { sku: string }[]).map(
        (r) => r.sku,
      ),
    ).toEqual(["KRS-C"]);

    // Stok awal ber-reason "initial" → SYSTEM; belum ada penyesuaian manual.
    const system = (await get("/adjustments/activity?source=SYSTEM")).body.data as {
      source: string;
    }[];
    expect(system).toHaveLength(2);
    expect(system.every((x) => x.source === "SYSTEM")).toBe(true);
    expect((await get("/adjustments/activity?source=ADJUSTMENT")).body.data).toEqual([]);
    expect((await get("/KRS-B/status")).body.data).toMatchObject({ sku: "KRS-B", inStock: 50 });
    expect((await get("/NOPE/status")).status).toBe(404);
    expect((await get("/stats")).body.data).toMatchObject({ totalSku: 3, totalOutOfStock: 1 });
  });

  it("tanpa login 401, tanpa permission 403", async () => {
    const anonymous = createApp(createTestContainer());
    expect((await anonymous.handle(new Request(`${BASE}/stats`))).status).toBe(401);
    const { app, container } = setup();
    const limited = signInAdmin(container, ["product.read"]);
    expect((await app.handle(new Request(`${BASE}/stats`, { headers: limited.read }))).status).toBe(
      403,
    );
  });
});
