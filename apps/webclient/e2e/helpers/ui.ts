import { expect, type Page } from "@playwright/test";

/** Menambah produk ke keranjang lewat halaman detail (`sku` = base SKU, mis. KURSI-001). */
export async function addToCart(page: Page, sku: string, quantity = 1) {
  await page.goto(`/product/${sku}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (let step = 1; step < quantity; step++) {
    await page.getByRole("button", { name: "Increase quantity" }).click();
  }
  await page.getByRole("button", { name: "Add to Cart" }).click();
  await expect(page.getByText(/added to bag/)).toBeVisible();
}

/** Mengisi seluruh langkah Details di /checkout (tanpa menekan Review Order). */
export async function fillCheckoutDetails(
  page: Page,
  buyer: { name: string; email: string; phone: string },
  postalCode = "40115",
) {
  await page.getByLabel("Full Name").fill(buyer.name);
  await page.getByLabel("Phone (WhatsApp)").fill(buyer.phone);
  await page.getByLabel("Email", { exact: true }).fill(buyer.email);
  await page.getByLabel("Street Address").fill("Jl. Mawar No. 1");
  await page.getByLabel("City").fill("Bandung");
  await page.getByLabel("Province").fill("Jawa Barat");
  await page.getByLabel("Postal Code").fill(postalCode);
}

/** Dari Details ke Review, menunggu ongkir selesai dihitung (tombol bayar aktif). */
export async function reviewOrder(page: Page) {
  await page.getByRole("button", { name: /Review Order/ }).click();
  await expect(page.getByRole("heading", { name: /Review/ })).toBeVisible();
}

/** Daftar lewat drawer akun (ikon Account di navbar → Create an account). */
export async function signUp(
  page: Page,
  user: { name: string; email: string; phone: string; password: string },
) {
  await page.goto("/");
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Full Name").fill(user.name);
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Phone").fill(user.phone);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Create Account" }).click();
  await expect(page.getByText("Account created")).toBeVisible();
}
