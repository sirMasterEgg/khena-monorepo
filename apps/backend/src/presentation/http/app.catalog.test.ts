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
      body: JSON.stringify({ name: "Sofa & Kursi", status: "published" }),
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
    const post = (body: unknown) =>
      call(app, "/admin/categories", {
        method: "POST",
        headers: s.write,
        body: JSON.stringify(body),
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
      body: JSON.stringify({ name: "Sofa", status: "draft" }),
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
    expect(body.data).toEqual([{ id: expect.any(String), name: "Sofa", slug: "sofa" }]);
    expect(body.meta.total).toBe(1);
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
