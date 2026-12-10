import { describe, expect, it } from "bun:test";
import { createTestContainer } from "../../../tests/helpers/test-container";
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
  });
  const variant = variants.seed({ productId: product.id, sku: "KURSI-001-BLK", price: 750_000 });
  stock.seed(variant.id, 20);
  const signIn = (userId = "u-7") => {
    container.fakes.userSession.session = {
      sessionId: "s",
      userId,
      name: "N",
      email: "n@x.com",
      phone: "0812",
    };
  };
  const add = (sku: string) =>
    call(app, "/wishlists", {
      method: "POST",
      headers: { ...JSON_HEADERS, cookie: "khena.session_token=x" },
      body: JSON.stringify({ sku }),
    });
  return { container, app, signIn, add };
}

describe("wishlist API", () => {
  it("tamu mendapat 401 di semua endpoint", async () => {
    const { app } = setup();
    expect((await call(app, "/wishlists")).res.status).toBe(401);
    expect(
      (
        await call(app, "/wishlists", {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({ sku: "KURSI-001" }),
        })
      ).res.status,
    ).toBe(401);
    expect((await call(app, "/wishlists/KURSI-001", { method: "DELETE" })).res.status).toBe(401);
  });

  it("POST: 201 saat baru, 200 saat sudah ada, 404 untuk SKU tak dikenal, 422 tanpa sku", async () => {
    const { signIn, add, app } = setup();
    signIn();
    const first = await add("kursi-001");
    expect(first.res.status).toBe(201);
    expect(first.body).toEqual({ data: { sku: "KURSI-001" } });
    expect((await add("KURSI-001")).res.status).toBe(200);
    const missing = await add("TIDAK-ADA");
    expect(missing.res.status).toBe(404);
    expect(missing.body.error).toMatchObject({ code: "NOT_FOUND", message: "product not found" });
    const invalid = await call(app, "/wishlists", {
      method: "POST",
      headers: { ...JSON_HEADERS, cookie: "khena.session_token=x" },
      body: JSON.stringify({}),
    });
    expect(invalid.res.status).toBe(422);
  });

  it("GET: daftar ringkasan produk dengan meta paginasi, actor user dicatat di baris", async () => {
    const { signIn, add, app, container } = setup();
    signIn("u-9");
    await add("KURSI-001");
    const list = await call(app, "/wishlists?page=1&limit=10", {
      headers: { cookie: "khena.session_token=x" },
    });
    expect(list.res.status).toBe(200);
    expect(list.body.meta).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });
    expect(list.body.data[0].product).toMatchObject({
      sku: "KURSI-001",
      name: "Kursi Gamma",
      price: 750_000,
      stock: 20,
    });
    expect(container.fakes.access.wishlists.rows[0]).toMatchObject({
      userId: "u-9",
      createdBy: "user:u-9",
    });
  });

  it("DELETE: 200 lalu 404 untuk yang sudah dihapus", async () => {
    const { signIn, add, app } = setup();
    signIn();
    await add("KURSI-001");
    const del = () =>
      call(app, "/wishlists/KURSI-001", {
        method: "DELETE",
        headers: { cookie: "khena.session_token=x" },
      });
    expect((await del()).res.status).toBe(200);
    const again = await del();
    expect(again.res.status).toBe(404);
    expect(again.body.error.message).toBe("wishlist item not found");
  });
});
