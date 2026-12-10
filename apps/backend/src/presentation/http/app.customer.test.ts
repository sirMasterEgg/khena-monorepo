import { describe, expect, it } from "bun:test";
import type { PermissionCode } from "@khena/shared";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

const BASE = "http://localhost/api/admin";

interface Json {
  data?: Record<string, unknown>;
  meta?: Record<string, unknown>;
  error?: { code: string; message: string };
}

function setup(
  permissions: PermissionCode[] = ["customer.create", "customer.read", "customer.update"],
) {
  const container = createTestContainer();
  const app = createApp(container);
  const admin = signInAdmin(container, permissions);
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await app.handle(
      new Request(`${BASE}${path}`, {
        method,
        headers: method === "GET" ? admin.read : admin.write,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    return res;
  };
  const json = async (method: string, path: string, body?: unknown) => {
    const res = await call(method, path, body);
    return { res, body: (await res.json()) as Json };
  };
  return { container, app, admin, call, json };
}

const payload = { name: "Siti Aminah", email: "Siti@Example.com", phone: "081234567890" };

describe("/api/admin/customers", () => {
  it("buat, detail, ubah, duplikat 409, validasi 422", async () => {
    const { json } = setup();
    const created = await json("POST", "/customers", payload);
    expect(created.res.status).toBe(201);
    expect(created.body.data).toMatchObject({ email: "siti@example.com", totalOrder: 0 });
    const id = created.body.data?.id as string;

    const dup = await json("POST", "/customers", { ...payload, phone: "089999999999" });
    expect(dup.res.status).toBe(409);
    expect(dup.body.error).toMatchObject({ code: "CONFLICT", message: "email already exists" });

    expect((await json("POST", "/customers", { ...payload, name: "123" })).res.status).toBe(422);

    const detail = await json("GET", `/customers/${id}`);
    expect(detail.body.data).toMatchObject({
      segment: "new",
      averageOrder: 0,
      orders: { items: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } },
    });
    expect(detail.body.data).not.toHaveProperty("userId");

    const patched = await json("PATCH", `/customers/${id}`, { internalNotes: "pelanggan lama" });
    expect(patched.body.data).toMatchObject({ internalNotes: "pelanggan lama" });
    expect((await json("PATCH", `/customers/${id}`, {})).res.status).toBe(422);
    expect((await json("GET", "/customers/00000000-0000-4000-8000-000000000000")).res.status).toBe(
      404,
    );
  });

  it("list dengan filter segmen, stats, dan export csv sebagai file", async () => {
    const { json, call, container } = setup();
    await json("POST", "/customers", payload);
    container.fakes.access.customers.seed({
      name: "Vip Besar",
      email: "vip@x.com",
      phone: "0811",
      lifetimeValue: 500_000_000,
      joinedAt: new Date("2020-01-01T00:00:00.000Z"),
    });

    const list = await json("GET", "/customers?segment=vip");
    expect(list.body.meta).toMatchObject({ page: 1, limit: 20, total: 1 });
    expect(list.body).toMatchObject({ data: [{ name: "Vip Besar", segment: "vip" }] });
    expect((await json("GET", "/customers?segment=regular")).res.status).toBe(422);

    const stats = await json("GET", "/customers/stats");
    expect(stats.body.data).toMatchObject({ totalCustomers: 2, vipCustomers: 1 });

    const csv = await call("GET", "/customers/bulk");
    expect(csv.status).toBe(200);
    expect(csv.headers.get("content-type")).toContain("text/csv");
    expect(csv.headers.get("content-disposition")).toContain("attachment");
    expect(await csv.text()).toStartWith(
      "name,email,phone,total_order,lifetime_value,average_order,customer_segment,joined_at",
    );
  });

  it("tanpa permission customer.read → 403", async () => {
    const { json } = setup(["product.read"]);
    expect((await json("GET", "/customers")).res.status).toBe(403);
    expect((await json("GET", "/customers/bulk")).res.status).toBe(403);
  });
});
