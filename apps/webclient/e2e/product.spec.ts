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
    headers: { Origin: APP, "X-Captcha-Response": "XXXX.DUMMY.TOKEN.XXXX" },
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

test("varian habis menampilkan tombol Sold Out nonaktif tanpa janji pickup", async ({ page }) => {
  await page.goto("/product/SOFA-001");
  // Klik sebelum hydrate selesai tidak berefek, jadi diulang sampai varian terpilih.
  const white = page.getByRole("button", { name: "Putih" });
  await expect(async () => {
    await white.click();
    await expect(white).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
  await expect(page.getByRole("button", { name: "Sold Out" })).toBeDisabled();
  await expect(page.getByText("Pickup available")).toHaveCount(0);
});

test("SKU yang tidak ada menampilkan halaman 404", async ({ page }) => {
  const response = await page.goto("/product/TIDAK-ADA");
  expect(response?.status()).toBe(404);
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

test("accordion Dimensions menampilkan berat dalam kg", async ({ page }) => {
  await page.goto("/product/SOFA-001");
  const dimensions = page.getByRole("button", { name: "Dimensions" });
  // Klik sebelum hydrate selesai tidak berefek, jadi diulang sampai terbuka.
  await expect(async () => {
    if ((await dimensions.getAttribute("aria-expanded")) !== "true") await dimensions.click();
    await expect(dimensions).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass();
  // Seed: SOFA-001 beratnya 40.000 gram.
  await expect(page.getByText("Weight: 40 kg", { exact: true })).toBeVisible();
});
