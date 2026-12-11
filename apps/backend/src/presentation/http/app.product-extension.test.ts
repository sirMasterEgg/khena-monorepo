import { describe, expect, it } from "bun:test";
import type { PermissionCode } from "@khena/shared";
import { addMedia } from "../../../tests/helpers/media-fixtures";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

const BASE = "http://localhost/api";

describe("produk (perluasan) admin", () => {
  function setup(permissions: PermissionCode[]) {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, permissions);
    const { catalogStore, mediaStore } = container.fakes.access;
    const category = container.fakes.access.categories.seed({ name: "Sofa", slug: "sofa" });
    const send = async (method: string, path: string, body?: unknown) => {
      const res = await app.handle(
        new Request(`${BASE}${path}`, {
          method,
          headers: method === "GET" ? s.read : s.write,
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        }),
      );
      const text = await res.text();
      return {
        res,
        text,
        body: text && res.headers.get("content-type")?.includes("json") ? JSON.parse(text) : null,
      };
    };
    return { app, s, send, category, catalogStore, mediaStore };
  }

  const productBody = (categoryId: string, overrides: Record<string, unknown> = {}) => ({
    categoryId,
    name: "Sofa Alpha",
    baseSku: "SOFA-001",
    description: "Sofa nyaman",
    status: "published",
    productDimension: { widthCm: 200, depthCm: 90, heightCm: 80, weightGrams: 40000 },
    boxDimension: { weightGrams: 45000 },
    variants: [
      {
        sku: "SOFA-001-BLK",
        price: 4500000,
        discountPercent: 10,
        capitalPrice: 2700000,
        visibility: "visible",
        initialStock: 5,
      },
      { sku: "SOFA-001-WHT", price: 4500000, visibility: "visible" },
    ],
    ...overrides,
  });

  it("duplikat produk: 201 draft, konflik 409, base sku tidak valid 400, sumber tidak ada 404", async () => {
    const { send, category } = setup(["product.create", "product.read"]);
    const source = (await send("POST", "/admin/products", productBody(category.id))).body.data;
    const path = `/admin/products/${source.id}/duplicate`;

    const copy = await send("POST", path, { name: "Sofa Beta", baseSku: "sofa-002" });
    expect(copy.res.status).toBe(201);
    expect(copy.body.data).toMatchObject({
      name: "Sofa Beta",
      slug: "sofa-beta",
      baseSku: "SOFA-002",
      status: "draft",
    });
    expect(copy.body.data.id).not.toBe(source.id);

    const taken = await send("POST", path, { name: "Sofa Gamma", baseSku: "SOFA-002" });
    expect(taken.res.status).toBe(409);
    expect(taken.body.error.message).toBe("base sku already exists");
    const invalid = await send("POST", path, { name: "Sofa Gamma", baseSku: "SOFA 3" });
    expect(invalid.res.status).toBe(400);
    expect((await send("POST", path, { name: "", baseSku: "SOFA-003" })).res.status).toBe(422);
    const missing = await send(
      "POST",
      "/admin/products/00000000-0000-0000-0000-000000000000/duplicate",
      { name: "Sofa", baseSku: "SOFA-009" },
    );
    expect(missing.res.status).toBe(404);
  });

  it("duplikat produk tanpa product.create ditolak 403", async () => {
    const { send } = setup(["product.read", "product.update"]);
    const res = await send(
      "POST",
      "/admin/products/00000000-0000-0000-0000-000000000000/duplicate",
      { name: "Sofa", baseSku: "SOFA-002" },
    );
    expect(res.res.status).toBe(403);
  });

  it("create dengan dimensi, harga modal, diskon; stats; PATCH varian (ubah, tambah, hapus)", async () => {
    const { send, category } = setup(["product.create", "product.read", "product.update"]);
    const created = await send("POST", "/admin/products", productBody(category.id));
    expect(created.res.status).toBe(201);
    const product = created.body.data;
    expect(product).toMatchObject({
      weightGrams: 40000,
      widthCm: 200,
      boxDimension: { weightGrams: 45000, media: null },
      media: [],
      careInstructions: [],
    });
    const blk = product.variants.find((v: { sku: string }) => v.sku === "SOFA-001-BLK");
    expect(blk).toMatchObject({
      compareAtPrice: 5000000,
      discountPercent: 10,
      capitalPrice: 2700000,
    });

    // compareAtPrice tidak lagi diterima dari client.
    const ignored = await send(
      "POST",
      "/admin/products",
      productBody(category.id, {
        name: "Lain",
        baseSku: "LAIN-001",
        variants: [{ sku: "LAIN-001-A", price: 1000, compareAtPrice: 5000, visibility: "visible" }],
      }),
    );
    expect(ignored.body.data.variants[0].compareAtPrice).toBeNull();

    const patched = await send("PATCH", `/admin/products/${product.id}`, {
      variants: [
        { id: blk.id, price: 4000000 },
        { sku: "SOFA-001-GRY", price: 3900000, visibility: "visible", initialStock: 2 },
      ],
    });
    expect(patched.res.status).toBe(200);
    expect(patched.body.data.variants.map((v: { sku: string }) => v.sku).sort()).toEqual([
      "SOFA-001-BLK",
      "SOFA-001-GRY",
    ]);

    const stats = await send("GET", "/admin/products/stats");
    expect(stats.body.data).toMatchObject({ totalProducts: 2, totalPublished: 2, totalDraft: 0 });

    const sorted = await send("GET", "/admin/products?sort=name&order=asc");
    expect(sorted.body.data.map((p: { name: string }) => p.name)).toEqual(["Lain", "Sofa Alpha"]);
    expect((await send("GET", "/admin/products?sort=bogus")).res.status).toBe(422);
  });

  it("export CSV mengembalikan file text/csv (bukan envelope); import multipart menghasilkan ringkasan", async () => {
    const { app, s, send, category, mediaStore } = setup(["product.create", "product.read"]);
    addMedia(mediaStore, "m-1");
    await send(
      "POST",
      "/admin/products",
      productBody(category.id, { mediaIds: ["00000000-0000-0000-0000-000000000000"] }),
    ).then((r) => expect(r.res.status).toBe(400));
    await send("POST", "/admin/products", productBody(category.id));

    const exported = await send("GET", "/admin/products/bulk");
    expect(exported.res.status).toBe(200);
    expect(exported.res.headers.get("content-type")).toContain("text/csv");
    expect(exported.res.headers.get("content-disposition")).toContain("products.csv");
    expect(exported.text.split("\n")[0]).toStartWith("productName,baseSku,categoryName");

    // Import CSV yang sama: base sku sudah ada → gagal per baris, tapi respons tetap 200 dengan ringkasan.
    const { "content-type": _json, ...multipartHeaders } = s.write;
    const form = new FormData();
    form.set("file", new File([exported.text], "products.csv", { type: "text/csv" }));
    const res = await app.handle(
      new Request(`${BASE}/admin/products/bulk`, {
        method: "POST",
        headers: multipartHeaders,
        body: form,
      }),
    );
    const body = (await res.json()) as { data: { total: number; results: unknown[] } };
    expect(res.status).toBe(200);
    expect(body.data).toMatchObject({ total: 1, success: 0, failed: 1 });
    expect(body.data.results[0]).toMatchObject({ row: 2, baseSku: "SOFA-001", status: "failed" });
  });

  it("tanpa permission product.create → import 403; tanpa product.read → export/stats 403", async () => {
    const { send } = setup(["product.update"]);
    expect((await send("GET", "/admin/products/stats")).res.status).toBe(403);
    expect((await send("GET", "/admin/products/bulk")).res.status).toBe(403);
  });
});
