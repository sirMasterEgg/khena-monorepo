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

  it("daftar room type boleh dibaca dengan category.read, tulis tetap room_type.*", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const list = (headers: Record<string, string>) => call(app, "/admin/room-types", { headers });

    const viewer = signInAdmin(container, ["category.read"]);
    expect((await list(viewer.read)).res.status).toBe(200);
    const create = await call(app, "/admin/room-types", {
      method: "POST",
      headers: viewer.write,
      body: JSON.stringify({ name: "Living Room" }),
    });
    expect(create.res.status).toBe(403);

    const unrelated = signInAdmin(container, ["product.read"]);
    expect((await list(unrelated.read)).res.status).toBe(403);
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

  it("tulis care instruction: CRUD, 400, 409, dan 403 tanpa permission", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, [
      "care_instruction.create",
      "care_instruction.read",
      "care_instruction.update",
      "care_instruction.delete",
    ]);
    const send = (method: string, path: string, body?: unknown) =>
      call(app, `/admin/care-instructions${path}`, {
        method,
        headers: s.write,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });

    const created = await send("POST", "", { instruction: "Wipe clean" });
    expect(created.res.status).toBe(201);
    expect(created.body.data).toMatchObject({ instruction: "Wipe clean", sortOrder: 1 });
    expect(created.body.data.updatedAt).toBeString();

    const invalid = await send("POST", "", { instruction: "ab" });
    expect(invalid.res.status).toBe(400);
    expect(invalid.body.error.message).toBe("invalid care instruction");

    const duplicate = await send("POST", "", { instruction: "wipe CLEAN" });
    expect(duplicate.res.status).toBe(409);
    expect(duplicate.body.error.message).toBe("care instruction already exists");

    const updated = await send("PATCH", `/${created.body.data.id}`, { sortOrder: 5 });
    expect(updated.body.data).toMatchObject({ instruction: "Wipe clean", sortOrder: 5 });

    const removed = await send("DELETE", `/${created.body.data.id}`);
    expect(removed.body.data).toEqual({ id: created.body.data.id });
  });

  it("tulis care instruction ditolak tanpa permission masing-masing", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const s = signInAdmin(container, ["care_instruction.read"]);
    const id = "0193a1b2-0000-7000-8000-000000000001";
    for (const [method, path] of [
      ["POST", ""],
      ["PATCH", `/${id}`],
      ["DELETE", `/${id}`],
    ] as const) {
      const res = await call(app, `/admin/care-instructions${path}`, {
        method,
        headers: s.write,
        ...(method === "DELETE" ? {} : { body: JSON.stringify({ instruction: "Wipe clean" }) }),
      });
      expect(res.res.status).toBe(403);
    }
  });
});
