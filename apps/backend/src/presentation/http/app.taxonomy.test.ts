import { describe, expect, it } from "bun:test";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

const BASE = "http://localhost/api";

async function call(app: ReturnType<typeof createApp>, path: string, init?: RequestInit) {
  const res = await app.handle(new Request(`${BASE}${path}`, init));
  const text = await res.text();
  return { res, body: text ? JSON.parse(text) : null };
}

describe("room type, finish, care instruction, statistik kategori (admin)", () => {
  it("alur room type → kategori wajib room type → statistik → hapus dilindungi", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, [
      "room_type.create",
      "room_type.read",
      "room_type.update",
      "room_type.delete",
      "category.create",
      "category.read",
    ]);
    const post = (path: string, body: unknown) =>
      call(app, path, { method: "POST", headers: s.write, body: JSON.stringify(body) });

    const room = await post("/admin/room-types", { name: "Living Room" });
    expect(room.res.status).toBe(201);
    expect(room.body.data).toMatchObject({ slug: "living-room", categoryCount: 0 });

    // roomTypeId wajib saat membuat kategori
    expect((await post("/admin/categories", { name: "Sofa", status: "draft" })).res.status).toBe(
      422,
    );
    const category = await post("/admin/categories", {
      roomTypeId: room.body.data.id,
      name: "Sofa",
      status: "published",
    });
    expect(category.res.status).toBe(201);
    expect(category.body.data.roomType).toEqual({ id: room.body.data.id, name: "Living Room" });

    const stats = await call(app, "/admin/categories/stats", { headers: s.read });
    expect(stats.body.data).toEqual({
      totalCategories: 1,
      publishedCategories: 1,
      draftCategories: 0,
      roomGroups: 1,
    });

    const filtered = await call(app, `/admin/categories?roomTypeId=${room.body.data.id}`, {
      headers: s.read,
    });
    expect(filtered.body.data).toHaveLength(1);

    const del = await call(app, `/admin/room-types/${room.body.data.id}`, {
      method: "DELETE",
      headers: s.write,
    });
    expect(del.res.status).toBe(409);
    expect(del.body.error.message).toBe("room type is in use");
  });

  it("finish dan care instruction mengikuti permission", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, ["finish.create", "finish.read", "care_instruction.read"]);
    const created = await call(app, "/admin/finishes", {
      method: "POST",
      headers: s.write,
      body: JSON.stringify({ name: "Wood" }),
    });
    expect(created.res.status).toBe(201);
    expect((await call(app, "/admin/finishes", { headers: s.read })).body.data).toHaveLength(1);
    expect((await call(app, "/admin/care-instructions", { headers: s.read })).body.data).toEqual(
      [],
    );
    const denied = await call(app, `/admin/finishes/${created.body.data.id}`, {
      method: "DELETE",
      headers: s.write,
    });
    expect(denied.res.status).toBe(403);
  });
});
