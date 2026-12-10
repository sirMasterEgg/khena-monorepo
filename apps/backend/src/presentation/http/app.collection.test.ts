import { describe, expect, it } from "bun:test";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

const BASE = "http://localhost/api";

async function call(app: ReturnType<typeof createApp>, path: string, init?: RequestInit) {
  const res = await app.handle(new Request(`${BASE}${path}`, init));
  const text = await res.text();
  return { res, body: text ? JSON.parse(text) : null };
}

describe("collection (admin)", () => {
  it("alur buat, stats, ambil, ubah, hapus; stats tidak bentrok dengan :id", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, [
      "collection.create",
      "collection.read",
      "collection.update",
      "collection.delete",
    ]);
    const created = await call(app, "/admin/collections", {
      method: "POST",
      headers: s.write,
      body: JSON.stringify({ name: "Signature", status: "published" }),
    });
    expect(created.res.status).toBe(201);
    expect(created.body.data).toMatchObject({
      slug: "signature",
      totalProducts: 0,
      coverImage: null,
      items: [],
    });
    const id = created.body.data.id;

    const stats = await call(app, "/admin/collections/stats", { headers: s.read });
    expect(stats.body.data).toEqual({
      totalCollections: 1,
      published: 1,
      draft: 0,
      totalProductsInCollections: 0,
    });

    const patched = await call(app, `/admin/collections/${id}`, {
      method: "PATCH",
      headers: s.write,
      body: JSON.stringify({ name: "Signature 2", variantIds: [] }),
    });
    expect(patched.body.data.name).toBe("Signature 2");

    const list = await call(app, "/admin/collections?sort=name&order=asc", { headers: s.read });
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta.total).toBe(1);

    const dup = await call(app, "/admin/collections", {
      method: "POST",
      headers: s.write,
      body: JSON.stringify({ name: "Signature", status: "draft" }),
    });
    expect(dup.res.status).toBe(409);

    const del = await call(app, `/admin/collections/${id}`, { method: "DELETE", headers: s.write });
    expect(del.body.data).toEqual({ id });
    expect((await call(app, `/admin/collections/${id}`, { headers: s.read })).res.status).toBe(404);
  });

  it("tanpa permission → 403", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, ["collection.read"]);
    const res = await call(app, "/admin/collections", {
      method: "POST",
      headers: s.write,
      body: JSON.stringify({ name: "X1", status: "draft" }),
    });
    expect(res.res.status).toBe(403);
  });
});
