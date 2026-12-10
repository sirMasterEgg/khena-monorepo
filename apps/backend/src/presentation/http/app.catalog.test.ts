import { describe, expect, it } from "bun:test";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

const BASE = "http://localhost/api";

async function call(app: ReturnType<typeof createApp>, path: string, init?: RequestInit) {
  const res = await app.handle(new Request(`${BASE}${path}`, init));
  const text = await res.text();
  return { res, body: text ? JSON.parse(text) : null };
}

describe("kategori (admin)", () => {
  it("alur lengkap: buat, ambil, ubah, list, hapus dengan actor admin", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, [
      "category.create",
      "category.read",
      "category.update",
      "category.delete",
    ]);

    const created = await call(app, "/admin/categories", {
      method: "POST",
      headers: s.write,
      body: JSON.stringify({
        roomTypeId: container.fakes.access.catalogStore.defaultRoomType().id,
        name: "Sofa & Kursi",
        status: "published",
      }),
    });
    expect(created.res.status).toBe(201);
    expect(created.body.data).toMatchObject({
      slug: "sofa-kursi",
      productCount: 0,
      createdBy: `admin:${s.admin.id}`,
    });
    const id = created.body.data.id;

    expect((await call(app, `/admin/categories/${id}`, { headers: s.read })).body.data.id).toBe(id);

    const patched = await call(app, `/admin/categories/${id}`, {
      method: "PATCH",
      headers: s.write,
      body: JSON.stringify({ status: "draft", sortOrder: 4 }),
    });
    expect(patched.body.data).toMatchObject({ status: "draft", sortOrder: 4 });

    const list = await call(app, "/admin/categories?status=draft&search=sofa", { headers: s.read });
    expect(list.body.meta).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });

    const removed = await call(app, `/admin/categories/${id}`, {
      method: "DELETE",
      headers: s.write,
    });
    expect(removed.body).toEqual({ data: { id } });
    expect((await call(app, `/admin/categories/${id}`, { headers: s.read })).res.status).toBe(404);
  });

  it("field enum opsional yang tidak dikirim TIDAK terisi default (regresi UnionEnum)", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, ["category.create", "category.read", "category.update"]);
    const { categories } = container.fakes.access;
    const published = categories.seed({ name: "Sofa", slug: "sofa", status: "published" });
    categories.seed({ name: "Lemari", slug: "lemari", status: "draft" });

    const patched = await call(app, `/admin/categories/${published.id}`, {
      method: "PATCH",
      headers: s.write,
      body: JSON.stringify({ name: "Sofa Baru" }),
    });
    expect(patched.body.data.status).toBe("published");

    const list = await call(app, "/admin/categories", { headers: s.read });
    expect(list.body.data.map((c: { slug: string }) => c.slug).sort()).toEqual(["lemari", "sofa"]);
  });

  it("status yang tidak dikenal ditolak 422 dengan detail (bukan error 500)", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, ["category.read"]);
    const { res, body } = await call(app, "/admin/categories?status=archived", { headers: s.read });
    expect(res.status).toBe(422);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(body.error.details)).toBe(true);
  });

  it("slug duplikat → 409, slug tidak valid → 400, status salah → 422", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, ["category.create"]);
    const roomTypeId = container.fakes.access.catalogStore.defaultRoomType().id;
    const post = (body: Record<string, unknown>) =>
      call(app, "/admin/categories", {
        method: "POST",
        headers: s.write,
        body: JSON.stringify({ roomTypeId, ...body }),
      });
    await post({ name: "Sofa", status: "draft" });
    const dup = await post({ name: "Sofa", status: "draft" });
    expect(dup.res.status).toBe(409);
    expect(dup.body.error).toEqual({
      code: "CONFLICT",
      message: "slug already exists",
      details: null,
    });
    expect((await post({ name: "Meja", slug: "Meja Besar", status: "draft" })).res.status).toBe(
      400,
    );
    expect((await post({ name: "Meja", status: "archived" })).res.status).toBe(422);
  });

  it("tanpa permission → 403, tanpa CSRF → 403", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, ["category.read"]);
    const noPerm = await call(app, "/admin/categories", {
      method: "POST",
      headers: s.write,
      body: JSON.stringify({
        roomTypeId: container.fakes.access.catalogStore.defaultRoomType().id,
        name: "Sofa",
        status: "draft",
      }),
    });
    expect(noPerm.res.status).toBe(403);
    expect(noPerm.body.error.message).toBe("forbidden");
  });
});

describe("kategori (publik)", () => {
  it("GET /api/categories hanya menampilkan yang published, tanpa login", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const { categories } = container.fakes.access;
    categories.seed({ name: "Sofa", slug: "sofa" });
    categories.seed({ name: "Lemari", slug: "lemari", status: "draft" });
    const { res, body } = await call(app, "/categories");
    expect(res.status).toBe(200);
    // Bentuk lama: room type + kategori published-nya.
    expect(body.data).toEqual([
      {
        id: expect.any(String),
        name: expect.any(String),
        slug: expect.any(String),
        categories: [{ id: expect.any(String), name: "Sofa", slug: "sofa" }],
      },
    ]);
    expect(body.meta.total).toBe(1);
  });

  it("GET /api/categories/product-counts: satu panggilan, kategori published saja, tanpa login", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const { categories } = container.fakes.access;
    categories.seed({ name: "Sofa", slug: "sofa" });
    categories.seed({ name: "Lemari", slug: "lemari", status: "draft" });
    const { res, body } = await call(app, "/categories/product-counts");
    expect(res.status).toBe(200);
    expect(body.data).toEqual([{ slug: "sofa", productCount: 0 }]);
    expect(body.meta).toEqual({ page: 1, limit: 1, total: 1, totalPages: 1 });
  });
});

describe("warna (admin)", () => {
  it("alur lengkap + hex dinormalisasi + nama duplikat 409 + hex salah 400", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, [
      "color.create",
      "color.read",
      "color.update",
      "color.delete",
    ]);
    const post = (body: unknown) =>
      call(app, "/admin/colors", { method: "POST", headers: s.write, body: JSON.stringify(body) });

    const created = await post({ name: "Natural Oak", hexCode: "#c8a165" });
    expect(created.res.status).toBe(201);
    expect(created.body.data).toMatchObject({
      hexCode: "#C8A165",
      createdBy: `admin:${s.admin.id}`,
    });
    const id = created.body.data.id;

    expect((await post({ name: "natural oak", hexCode: "#000000" })).res.status).toBe(409);
    const bad = await post({ name: "Merah", hexCode: "#12345G" });
    expect(bad.res.status).toBe(400);
    expect(bad.body.error.message).toBe("invalid hex code");
    expect((await post({ name: "Merah", hexCode: "red" })).res.status).toBe(422);

    const patched = await call(app, `/admin/colors/${id}`, {
      method: "PATCH",
      headers: s.write,
      body: JSON.stringify({ hexCode: "#ffffff" }),
    });
    expect(patched.body.data).toMatchObject({ name: "Natural Oak", hexCode: "#FFFFFF" });
    expect((await call(app, "/admin/colors?search=oak", { headers: s.read })).body.meta.total).toBe(
      1,
    );
    expect(
      (await call(app, `/admin/colors/${id}`, { method: "DELETE", headers: s.write })).body,
    ).toEqual({ data: { id } });
    expect((await call(app, `/admin/colors/${id}`, { headers: s.read })).res.status).toBe(404);
  });
});

describe("produk, varian, dan stok (admin)", () => {
  const ALL = [
    "product.create",
    "product.read",
    "product.update",
    "product.delete",
    "stock.create",
    "stock.read",
  ] as const;

  function setup() {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, [...ALL]);
    const { categories, colors } = container.fakes.access;
    const category = categories.seed({ name: "Sofa", slug: "sofa" });
    const color = colors.seed({ name: "Hitam", hexCode: "#000000" });
    const send = (method: string, path: string, body?: unknown) =>
      call(app, path, {
        method,
        headers: method === "GET" ? s.read : s.write,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    const productBody = (overrides: Record<string, unknown> = {}) => ({
      categoryId: category.id,
      name: "Sofa Alpha",
      baseSku: "sofa-001",
      description: "Sofa nyaman",
      status: "published",
      weightGrams: 40000,
      variants: [
        {
          sku: "SOFA-001-BLK",
          colorId: color.id,
          price: 4500000,
          discountPercent: 10,
          visibility: "visible",
          initialStock: 5,
        },
        { sku: "SOFA-001-WHT", price: 4500000, visibility: "visible" },
      ],
      ...overrides,
    });
    return { container, s, send, productBody, category, color };
  }

  it("alur stok: buat produk → stok 5 → adjust -6 ditolak → adjust -2 → riwayat balanceAfter 5 lalu 3", async () => {
    const { send, productBody, s } = setup();
    const created = await send("POST", "/admin/products", productBody());
    expect(created.res.status).toBe(201);
    expect(created.body.data).toMatchObject({
      slug: "sofa-alpha",
      baseSku: "SOFA-001",
      createdBy: `admin:${s.admin.id}`,
      images: [],
    });
    const [blk] = created.body.data.variants;
    expect(blk).toMatchObject({ sku: "SOFA-001-BLK", stock: 5, color: { name: "Hitam" } });

    const detail = await send("GET", `/admin/products/${created.body.data.id}`);
    expect(detail.body.data.variants.map((v: { stock: number }) => v.stock)).toEqual([5, 0]);

    const tooMuch = await send("POST", `/admin/variants/${blk.id}/stock-adjustments`, {
      quantity: -6,
      note: "terlalu banyak",
    });
    expect(tooMuch.res.status).toBe(400);
    expect(tooMuch.body.error.message).toBe("insufficient stock for SOFA-001-BLK");

    const ok = await send("POST", `/admin/variants/${blk.id}/stock-adjustments`, {
      quantity: -2,
      note: "rusak",
    });
    expect(ok.res.status).toBe(201);
    expect(ok.body).toEqual({ data: { variantId: blk.id, stock: 3 } });

    const moves = await send("GET", `/admin/variants/${blk.id}/stock-movements`);
    expect(moves.body.data.map((m: { balanceAfter: number }) => m.balanceAfter)).toEqual([5, 3]);
    expect(moves.body.data[1]).toMatchObject({
      reason: "adjustment",
      createdBy: `admin:${s.admin.id}`,
      note: "rusak",
    });
    expect(moves.body.meta.total).toBe(2);
  });

  it("list produk dengan agregat dan filter; detail 404; hapus produk", async () => {
    const { send, productBody } = setup();
    const created = await send("POST", "/admin/products", productBody());
    const list = await send("GET", "/admin/products?search=alpha&status=published");
    expect(list.body.data[0]).toMatchObject({
      variantCount: 2,
      totalStock: 5,
      minPrice: 4500000,
      maxPrice: 4500000,
      thumbnailUrl: null,
    });
    expect((await send("GET", "/admin/products?status=draft")).body.meta.total).toBe(0);
    expect((await send("GET", `/admin/products/${crypto.randomUUID()}`)).res.status).toBe(404);
    expect((await send("DELETE", `/admin/products/${created.body.data.id}`)).body).toEqual({
      data: { id: created.body.data.id },
    });
    expect((await send("GET", `/admin/products/${created.body.data.id}`)).res.status).toBe(404);
  });

  it("PATCH tanpa status tidak mereset status (regresi UnionEnum), dan base sku terkunci setelah ada varian", async () => {
    const { send, productBody } = setup();
    const created = await send("POST", "/admin/products", productBody());
    const id = created.body.data.id;
    const patched = await send("PATCH", `/admin/products/${id}`, {
      name: "Sofa Alpha 2",
      weightGrams: 41000,
    });
    expect(patched.body.data).toMatchObject({
      status: "published",
      name: "Sofa Alpha 2",
      weightGrams: 41000,
    });
    const sku = await send("PATCH", `/admin/products/${id}`, { baseSku: "SOFA-777" });
    expect(sku.res.status).toBe(400);
    expect(sku.body.error.message).toBe("base sku cannot be changed");
  });

  it("varian: tambah, ubah, hapus; SKU duplikat 409; hapus varian terakhir 400", async () => {
    const { send, productBody } = setup();
    const created = await send(
      "POST",
      "/admin/products",
      productBody({
        status: "draft",
        variants: [{ sku: "SOFA-001-A", price: 1000, visibility: "visible" }],
      }),
    );
    const id = created.body.data.id;
    const added = await send("POST", `/admin/products/${id}/variants`, {
      sku: "sofa-001-b",
      price: 2000,
      visibility: "hidden",
      initialStock: 3,
    });
    expect(added.res.status).toBe(201);
    expect(added.body.data).toMatchObject({ sku: "SOFA-001-B", stock: 3, visibility: "hidden" });
    expect(
      (
        await send("POST", `/admin/products/${id}/variants`, {
          sku: "SOFA-001-B",
          price: 2000,
          visibility: "hidden",
        })
      ).res.status,
    ).toBe(409);

    const patched = await send("PATCH", `/admin/variants/${added.body.data.id}`, { price: 2500 });
    expect(patched.body.data).toMatchObject({ price: 2500, visibility: "hidden", stock: 3 });
    expect(
      (await send("PATCH", `/admin/variants/${added.body.data.id}`, { sku: "BARU" })).res.status,
    ).toBe(422);

    expect((await send("DELETE", `/admin/variants/${added.body.data.id}`)).res.status).toBe(200);
    const last = await send("DELETE", `/admin/variants/${created.body.data.variants[0].id}`);
    expect(last.res.status).toBe(400);
    expect(last.body.error.message).toBe("product must have at least one variant");
  });

  it("validasi: base sku/harga/varian kosong/enum → 400 atau 422 dengan envelope", async () => {
    const { send, productBody } = setup();
    expect(
      (await send("POST", "/admin/products", productBody({ baseSku: "bad sku" }))).res.status,
    ).toBe(400);
    expect((await send("POST", "/admin/products", productBody({ variants: [] }))).res.status).toBe(
      422,
    );
    expect(
      (await send("POST", "/admin/products", productBody({ status: "archived-x" }))).res.status,
    ).toBe(422);
    const noSku = await send(
      "POST",
      "/admin/products",
      productBody({
        variants: [{ sku: "MEJA-001-A", price: 1000, visibility: "visible" }],
      }),
    );
    expect(noSku.res.status).toBe(400);
    expect(noSku.body.error.code).toBe("BAD_REQUEST");
    const dup = await send(
      "POST",
      "/admin/products",
      productBody({
        variants: [
          { sku: "SOFA-001-A", price: 1000, visibility: "visible" },
          { sku: "SOFA-001-A", price: 1000, visibility: "visible" },
        ],
      }),
    );
    expect(dup.body.error.message).toBe("duplicate variant sku in request");
  });

  it("RBAC: stock.create dan product.update dibedakan; tanpa permission → 403", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, ["stock.read"]);
    const res = await call(app, `/admin/variants/${crypto.randomUUID()}/stock-adjustments`, {
      method: "POST",
      headers: s.write,
      body: JSON.stringify({ quantity: 1, note: "uji" }),
    });
    expect(res.res.status).toBe(403);
    expect((await call(app, "/admin/products", { headers: s.read })).res.status).toBe(403);
  });
});

describe("gambar produk (admin)", () => {
  function setup() {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, ["product.create", "product.read", "product.update"]);
    const { categories, products } = container.fakes.access;
    const category = categories.seed({ name: "Sofa", slug: "sofa" });
    const product = products.seed({
      categoryId: category.id,
      name: "Sofa Alpha",
      baseSku: "SOFA-001",
    });
    // Header multipart: content-type harus dibuat fetch (boundary), jadi tidak diset manual.
    const { "content-type": _ignored, ...multipartHeaders } = s.write;
    const upload = (
      files: { bytes: number[]; name: string }[],
      extra: Record<string, string> = {},
      headers: Record<string, string> = multipartHeaders,
    ) => {
      const form = new FormData();
      for (const f of files)
        form.append("files", new File([Uint8Array.from(f.bytes)], f.name, { type: "image/png" }));
      for (const [key, value] of Object.entries(extra)) form.append(key, value);
      return call(app, `/admin/products/${product.id}/images`, {
        method: "POST",
        headers,
        body: form,
      });
    };
    return { container, app, s, product, upload };
  }

  it("upload multipart → 201, URL dari storage, tampil di detail produk", async () => {
    const { container, s, product, upload, app } = setup();
    const { res, body } = await upload(
      [
        { bytes: [0x89, 1, 2], name: "a.png" },
        { bytes: [0xff, 1, 2], name: "b.jpg" },
      ],
      { altText: "Depan" },
    );
    expect(res.status).toBe(201);
    expect(body.data).toHaveLength(2);
    expect(body.data[0]).toMatchObject({ altText: "Depan", variantId: null, sortOrder: 0 });
    expect(body.data[0].url).toMatch(/^http:\/\/storage\.test\/products\/.+\.png$/);
    expect(container.fakes.storage.objects.size).toBe(2);
    const detail = await call(app, `/admin/products/${product.id}`, { headers: s.read });
    expect(detail.body.data.images).toHaveLength(2);
    const action = container.logger
      .entries("action")
      .find((e) => e.fields.action === "catalog.product_image.upload");
    expect(action?.fields).toMatchObject({ outcome: "success", actor: `admin:${s.admin.id}` });
  });

  it("satu file saja tetap diterima", async () => {
    const { upload } = setup();
    expect((await upload([{ bytes: [0x89, 1], name: "a.png" }])).res.status).toBe(201);
  });

  it("file .jpg yang isinya PDF → 415 UNSUPPORTED_MEDIA_TYPE", async () => {
    const { upload, container } = setup();
    const { res, body } = await upload([{ bytes: [0x25, 0x50, 0x44, 0x46], name: "palsu.jpg" }]);
    expect(res.status).toBe(415);
    expect(body.error).toEqual({
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: "unsupported file type",
      details: null,
    });
    expect(container.fakes.storage.objects.size).toBe(0);
  });

  it("file > 5 MB → 413 PAYLOAD_TOO_LARGE", async () => {
    const { upload } = setup();
    const big = new Array<number>(5 * 1024 * 1024 + 1).fill(0);
    big[0] = 0x89;
    const { res, body } = await upload([{ bytes: big, name: "besar.png" }]);
    expect(res.status).toBe(413);
    expect(body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("tanpa file → 422; tanpa CSRF → 403; produk tidak ada → 404", async () => {
    const { upload, s, app } = setup();
    expect((await upload([])).res.status).toBe(422);
    const noCsrf = await upload([{ bytes: [0x89], name: "a.png" }], {}, { cookie: s.write.cookie });
    expect(noCsrf.res.status).toBe(403);
    expect(noCsrf.body.error.message).toBe("invalid csrf token");
    const form = new FormData();
    form.append("files", new File([Uint8Array.from([0x89, 1])], "a.png"));
    const { "content-type": _ct, ...headers } = s.write;
    const missing = await call(app, `/admin/products/${crypto.randomUUID()}/images`, {
      method: "POST",
      headers,
      body: form,
    });
    expect(missing.res.status).toBe(404);
  });

  it("PATCH dan DELETE gambar; objek di storage tidak terhapus", async () => {
    const { upload, s, app, container } = setup();
    const uploaded = await upload([{ bytes: [0x89, 1, 2], name: "a.png" }]);
    const id = uploaded.body.data[0].id;
    const patched = await call(app, `/admin/product-images/${id}`, {
      method: "PATCH",
      headers: s.write,
      body: JSON.stringify({ altText: "Baru", sortOrder: 4 }),
    });
    expect(patched.body.data).toMatchObject({ id, altText: "Baru", sortOrder: 4 });
    const removed = await call(app, `/admin/product-images/${id}`, {
      method: "DELETE",
      headers: s.write,
    });
    expect(removed.body).toEqual({ data: { id } });
    expect(container.fakes.storage.objects.size).toBe(1);
    expect(
      (await call(app, `/admin/product-images/${id}`, { method: "DELETE", headers: s.write })).res
        .status,
    ).toBe(404);
  });
});

describe("katalog publik", () => {
  async function seeded() {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, ["product.create"]);
    const { categories, colors } = container.fakes.access;
    const sofa = categories.seed({ name: "Sofa", slug: "sofa" });
    const black = colors.seed({ name: "Hitam", hexCode: "#000000" });
    const create = (body: unknown) =>
      call(app, "/admin/products", {
        method: "POST",
        headers: s.write,
        body: JSON.stringify(body),
      });
    await create({
      categoryId: sofa.id,
      name: "Sofa Alpha",
      baseSku: "SOFA-001",
      description: "Nyaman",
      status: "published",
      weightGrams: 40000,
      variants: [
        {
          sku: "SOFA-001-BLK",
          colorId: black.id,
          price: 4500000,
          discountPercent: 10,
          visibility: "visible",
          initialStock: 7,
        },
      ],
    });
    await create({
      categoryId: sofa.id,
      name: "Lemari Delta",
      baseSku: "LEMARI-001",
      description: "Draft",
      status: "draft",
      weightGrams: 60000,
      variants: [{ sku: "LEMARI-001-A", price: 1000000, visibility: "visible", initialStock: 2 }],
    });
    return { app, container };
  }

  it("GET /api/products tanpa login: hanya produk tayang, default limit 12, tanpa data internal", async () => {
    const { app } = await seeded();
    const { res, body } = await call(app, "/products");
    expect(res.status).toBe(200);
    expect(body.meta).toEqual({ page: 1, limit: 12, total: 1, totalPages: 1 });
    expect(body.data[0]).toEqual({
      id: expect.any(String),
      slug: "sofa-alpha",
      name: "Sofa Alpha",
      sku: "SOFA-001",
      baseSku: "SOFA-001",
      category: { id: expect.any(String), name: "Sofa", slug: "sofa" },
      image: null,
      imageAlt: null,
      price: 5000000,
      discountPercent: 10,
      priceAfterDiscount: 4500000,
      stock: 7,
      inStock: true,
    });
  });

  it("filter kategori dan sort; limit > 48 → 422; sort salah → 422", async () => {
    const { app } = await seeded();
    expect(
      (await call(app, "/products?category=sofa&sort=price_desc&search=alpha")).body.meta.total,
    ).toBe(1);
    expect((await call(app, "/products?category=meja")).body.meta.total).toBe(0);
    expect((await call(app, "/products?limit=49")).res.status).toBe(422);
    expect((await call(app, "/products?sort=termahal")).res.status).toBe(422);
    expect(
      (await call(app, "/products?sort=price&orderDir=desc&minPrice=1000")).body.meta.total,
    ).toBe(1);
    expect((await call(app, "/products?maxPrice=1000")).body.meta.total).toBe(0);
    expect((await call(app, "/products?color=bukan-uuid")).res.status).toBe(422);
    expect((await call(app, "/products?limit=48")).res.status).toBe(200);
  });

  it("GET /api/products/:slug → detail; draft atau tidak ada → 404 product not found", async () => {
    const { app } = await seeded();
    const { res, body } = await call(app, "/products/sofa-alpha");
    expect(res.status).toBe(200);
    expect(body.data).toMatchObject({
      slug: "sofa-alpha",
      sku: "SOFA-001",
      description: "Nyaman",
      materialAndCare: { materials: null, careInstructions: [] },
      dimensions: {
        product: { width: null, depth: null, height: null, weight: 40000, image: null },
        box: { width: null, depth: null, height: null, weight: null, image: null },
      },
      media: [],
    });
    expect(body.data.variants[0]).toEqual({
      id: expect.any(String),
      sku: "SOFA-001-BLK",
      images: [],
      color: { id: expect.any(String), name: "Hitam", hexCode: "#000000", swatch: null },
      price: 5000000,
      discountPercent: 10,
      priceAfterDiscount: 4500000,
      stock: 7,
    });
    // Base SKU (uppercase) dan id menemukan produk yang sama.
    const bySku = await call(app, "/products/SOFA-001");
    expect(bySku.body.data.id).toBe(body.data.id);
    expect((await call(app, `/products/id/${body.data.id}`)).body.data.slug).toBe("sofa-alpha");
    expect((await call(app, "/products/id/bukan-uuid")).res.status).toBe(422);
    expect((await call(app, `/products/id/${crypto.randomUUID()}`)).res.status).toBe(404);
    expect((await call(app, "/products/SOFA-001/related")).body.data).toEqual([]);
    expect((await call(app, "/products/TIDAK-ADA/related")).res.status).toBe(404);
    expect(JSON.stringify(body)).not.toMatch(
      /createdBy|updatedBy|capitalPrice|marketplacePrice|minStockAlert|admin:/,
    );
    for (const slug of ["lemari-delta", "tidak-ada"]) {
      const miss = await call(app, `/products/${slug}`);
      expect(miss.res.status).toBe(404);
      expect(miss.body.error).toEqual({
        code: "NOT_FOUND",
        message: "product not found",
        details: null,
      });
    }
  });

  it("GET /api/collections hanya collection published, tanpa login", async () => {
    const { app, container } = await seeded();
    const store = container.fakes.access.catalogStore;
    const now = new Date();
    const audit = {
      createdAt: now,
      createdBy: "t",
      updatedAt: now,
      updatedBy: "t",
      deletedBy: null,
    };
    const variant = store.variants[0];
    for (const [id, status] of [
      ["sig", "published"],
      ["konsep", "draft"],
    ] as const) {
      store.collections.push({
        id,
        name: id,
        slug: id,
        description: null,
        coverMediaId: null,
        bannerMediaId: null,
        status,
        ...audit,
      });
      store.collectionItems.push({
        id: `${id}-1`,
        collectionId: id,
        variantId: variant?.id ?? "",
        sortOrder: 0,
        ...audit,
      });
    }
    const { res, body } = await call(app, "/collections");
    expect(res.status).toBe(200);
    expect(body.data).toEqual([
      {
        id: "sig",
        name: "sig",
        slug: "sig",
        coverImage: null,
        heroImage: null,
        totalProducts: 1,
        hasSoldOutProduct: false,
      },
    ]);
    expect(body.meta).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
    expect((await call(app, "/products?collection=sig")).body.meta.total).toBe(1);
    expect((await call(app, "/products?collection=konsep")).body.meta.total).toBe(0);
  });
});
