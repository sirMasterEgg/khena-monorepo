import { expect, test } from "@playwright/test";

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
