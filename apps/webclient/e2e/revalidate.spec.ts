import { expect, test } from "@playwright/test";
import { adminDelete, adminPatch, adminPost } from "./helpers/admin";

// Endpoint revalidasi cache yang dipanggil backend (K53). Secret dummy berasal dari playwright.config.ts.
const SECRET = process.env.E2E_REVALIDATE_SECRET ?? "";
const ENDPOINT = "/api/revalidate";

test("revalidasi tanpa secret atau dengan secret salah ditolak 401", async ({ request }) => {
  const data = { tags: ["products"] };

  const missing = await request.post(ENDPOINT, { data });
  expect(missing.status()).toBe(401);
  expect(await missing.json()).toEqual({ ok: false });

  const wrong = await request.post(ENDPOINT, {
    data,
    headers: { "X-Revalidate-Secret": `${SECRET}x` },
  });
  expect(wrong.status()).toBe(401);
});

test("revalidasi dengan secret benar menerima tag yang valid saja", async ({ request }) => {
  const headers = { "X-Revalidate-Secret": SECRET };

  const ok = await request.post(ENDPOINT, {
    headers,
    data: { tags: ["products", "products:detail", "pages:home"] },
  });
  expect(ok.status()).toBe(200);
  expect(await ok.json()).toEqual({ ok: true, revalidated: 3 });

  for (const tags of [[], ["Produk Baru"], ["a".repeat(201)], Array(51).fill("products")]) {
    const invalid = await request.post(ENDPOINT, { headers, data: { tags } });
    expect(invalid.status()).toBe(400);
  }
});

test("perubahan koleksi di admin langsung tampil di storefront", async ({ page, request }) => {
  const name = `E2E Koleksi ${Date.now()}`;
  const id = await adminPost(request, "/admin/collections", {
    name,
    status: "published",
    variantIds: [],
  });
  // Buka dulu supaya daftar koleksi masuk cache Next (revalidate 60 detik).
  await page.goto("/collections");
  await expect(page.getByText(name, { exact: true }).first()).toBeVisible();

  const renamed = `${name} Baru`;
  await adminPatch(request, `/admin/collections/${id}`, { name: renamed });
  // Batas waktu jauh di bawah masa cache: hanya bisa lolos kalau backend memicu revalidasi.
  await expect(async () => {
    await page.goto("/collections");
    await expect(page.getByText(renamed, { exact: true }).first()).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 15_000 });

  await adminDelete(request, `/admin/collections/${id}`);
});
