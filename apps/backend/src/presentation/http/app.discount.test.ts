import { describe, expect, it } from "bun:test";
import type { PermissionCode } from "@khena/shared";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

interface Json {
  data?: Record<string, unknown>;
  meta?: Record<string, unknown>;
  error?: { code: string; message: string };
}

const ALL: PermissionCode[] = [
  "discount.create",
  "discount.read",
  "discount.update",
  "discount.delete",
];

function setup(permissions: PermissionCode[] = ALL) {
  const container = createTestContainer();
  const app = createApp(container);
  const admin = signInAdmin(container, permissions);
  const json = async (method: string, path: string, body?: unknown) => {
    const res = await app.handle(
      new Request(`http://localhost/api${path}`, {
        method,
        headers: method === "GET" ? admin.read : admin.write,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    return { res, body: (await res.json()) as Json };
  };
  return { container, app, admin, json };
}

const payload = {
  code: "hemat10",
  discountType: "percentage",
  discountValue: 10,
  appliesToType: "all_products",
  startDate: "2026-01-01T00:00:00.000Z",
  endDate: "2099-01-01T00:00:00.000Z",
  status: "active",
};

describe("/api/admin/discounts", () => {
  it("CRUD dengan envelope, status turunan, duplikat 409 dan aturan 400", async () => {
    const { json } = setup();
    const created = await json("POST", "/admin/discounts", payload);
    expect(created.res.status).toBe(201);
    expect(created.body.data).toMatchObject({
      code: "HEMAT10",
      status: "active",
      used: 0,
      targetName: null,
    });
    const id = created.body.data?.id as string;

    expect((await json("POST", "/admin/discounts", payload)).body.error).toMatchObject({
      code: "CONFLICT",
      message: "discount code already exists",
    });
    const bad = await json("POST", "/admin/discounts", {
      ...payload,
      code: "X2",
      discountValue: 101,
    });
    expect(bad.res.status).toBe(400);
    expect(bad.body.error?.message).toBe("percentage value must be between 1 and 100");
    expect(
      (await json("POST", "/admin/discounts", { ...payload, code: "X3", appliesToType: "x" })).res
        .status,
    ).toBe(422);
    expect(
      (
        await json("POST", "/admin/discounts", {
          ...payload,
          code: "X4",
          appliesToType: "product",
          appliesToId: "bukan-uuid",
        })
      ).res.status,
    ).toBe(422);

    const list = await json("GET", "/admin/discounts?status=active&search=hem");
    expect(list.body.meta).toMatchObject({ page: 1, limit: 20, total: 1 });
    expect((await json("GET", "/admin/discounts?status=scheduled")).body.meta).toMatchObject({
      total: 0,
    });
    expect((await json("GET", "/admin/discounts?status=bogus")).res.status).toBe(422);

    expect((await json("GET", "/admin/discounts/stats")).body.data).toMatchObject({
      totalActiveDiscounts: 1,
      statusCounts: { all: 1, active: 1 },
    });
    expect(
      (await json("PATCH", `/admin/discounts/${id}`, { status: "inactive" })).body.data,
    ).toMatchObject({
      status: "inactive",
    });
    // PATCH kosong tidak mengubah apa pun (sama dengan backend lama).
    expect((await json("PATCH", `/admin/discounts/${id}`, {})).body.data).toMatchObject({
      status: "inactive",
    });
    expect((await json("DELETE", `/admin/discounts/${id}`)).body.data).toEqual({ id });
    expect((await json("GET", `/admin/discounts/${id}`)).res.status).toBe(404);
  });

  it("tanpa permission → 403", async () => {
    const { json } = setup(["product.read"]);
    expect((await json("GET", "/admin/discounts")).res.status).toBe(403);
  });
});

describe("POST /api/promo/validate dan checkout", () => {
  function withCatalog() {
    const ctx = setup();
    const { access } = ctx.container.fakes;
    const product = access.products.seed({
      categoryId: "c",
      name: "Kursi",
      baseSku: "K",
      status: "published",
    });
    access.categories.seed({ id: "c", name: "Kursi", slug: "kursi" });
    access.variants.seed({
      id: crypto.randomUUID(),
      productId: product.id,
      sku: "K-1",
      price: 100_000,
    });
    return ctx;
  }

  it("publik: hasil validasi, 400 untuk kode salah, 422 untuk body salah", async () => {
    const { app, json } = withCatalog();
    await json("POST", "/admin/discounts", payload);
    const call = (body: unknown) =>
      app.handle(
        new Request("http://localhost/api/promo/validate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      );
    const ok = await call({ code: "hemat10", items: [{ sku: "K-1", quantity: 2 }] });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({
      data: {
        code: "HEMAT10",
        discountType: "percentage",
        discountValue: 10,
        subtotal: 200_000,
        eligibleSubtotal: 200_000,
        discountAmount: 20_000,
        freeShipping: false,
      },
    });
    const wrong = await call({ code: "SALAH", items: [{ sku: "K-1", quantity: 1 }] });
    expect(wrong.status).toBe(400);
    expect(((await wrong.json()) as Json).error?.message).toBe("promo code not found");
    expect((await call({ code: "HEMAT10", items: [] })).status).toBe(422);

    // `email` diteruskan ke use case (bukan dibuang skema) dan formatnya divalidasi.
    await json("POST", "/admin/discounts", {
      ...payload,
      code: "NEWS",
      appliesToType: "newsletter_subscribers",
    });
    await json("POST", "/newsletter/subscribe", { email: "sub@example.com" });
    const items = [{ sku: "K-1", quantity: 1 }];
    expect((await call({ code: "NEWS", items, email: "Sub@Example.com" })).status).toBe(200);
    expect((await call({ code: "NEWS", items })).status).toBe(400);
    expect((await call({ code: "NEWS", items, email: "bukan-email" })).status).toBe(422);
  });
});
