import { expect, type Page, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;
const APP = `http://localhost:${process.env.E2E_APP_PORT ?? "3100"}`;

/**
 * Daftar lewat API langsung (UI sign up baru ada di tahap 4). Cookie sesi tersimpan di konteks
 * browser (host `localhost`, tidak peduli port), jadi fetch lintas-origin dari app ikut login.
 */
async function signUpViaApi(page: Page) {
  const identity = uniqueIdentity("wish");
  const response = await page.context().request.post(`${API}/auth/sign-up/email`, {
    headers: { Origin: APP },
    data: { name: "Wishlist Buyer", password: "abcd1234", ...identity },
  });
  expect(response.ok()).toBe(true);
}

test("detail produk menampilkan varian, harga, dan produk terkait", async ({ page }) => {
  await page.goto("/product/SOFA-001");
  await expect(page.getByRole("heading", { level: 1, name: "Sofa Alpha" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to Cart" })).toBeVisible();
  await expect(page.getByText("Related Pieces")).toBeVisible();
});

test("SKU yang tidak ada menampilkan halaman 404", async ({ page }) => {
  await page.goto("/product/TIDAK-ADA");
  // Dengan Cache Components cangkang halaman sudah terkirim (200) sebelum SKU diperiksa, jadi 404
  // ditandai lewat isi halaman dan meta noindex, bukan status HTTP.
  await expect(page.getByRole("heading", { level: 1, name: "Page Not Found" })).toBeVisible();
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
});

test("redirect permanen dari /produk/:slug ke /product/:slug", async ({ request }) => {
  const response = await request.get("/produk/SOFA-001", { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers().location).toContain("/product/SOFA-001");
});

test("tambah ke keranjang dari detail produk menyimpan item", async ({ page }) => {
  await page.goto("/product/SOFA-001");
  await page.getByRole("button", { name: "Add to Cart" }).click();
  await expect(page.getByText("Sofa Alpha added to bag")).toBeVisible();
  const stored = await page.evaluate(() => window.localStorage.getItem("khena.cart.v1"));
  expect(stored).toContain("SOFA-001");
});

test("wishlist wajib login: tamu tidak menyimpan apa pun", async ({ page }) => {
  await page.goto("/product/SOFA-001");
  const heart = page.getByRole("button", { name: /Save .* to wishlist/ }).first();
  await heart.click();
  await expect(page.getByRole("button", { name: /Remove .* from wishlist/ })).toHaveCount(0);
});

test("wishlist user: simpan, bertahan setelah reload, lalu hapus", async ({ page }) => {
  await signUpViaApi(page);
  await page.goto("/product/SOFA-001");
  // Kartu Related Pieces: simpan produk pertama.
  const save = page.getByRole("button", { name: /Save .* to wishlist/ }).first();
  await save.click();
  const remove = page.getByRole("button", { name: /Remove .* from wishlist/ });
  await expect(remove).toHaveCount(1);

  await page.reload();
  await expect(page.getByRole("button", { name: /Remove .* from wishlist/ })).toHaveCount(1);

  await page.getByRole("button", { name: /Remove .* from wishlist/ }).click();
  await expect(page.getByRole("button", { name: /Remove .* from wishlist/ })).toHaveCount(0);
});
