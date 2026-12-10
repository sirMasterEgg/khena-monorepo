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
