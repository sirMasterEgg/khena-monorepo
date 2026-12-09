import { expect, type Page } from "@playwright/test";

/** Menambah produk ke keranjang lewat halaman detail. */
export async function addToCart(page: Page, slug: string, quantity = 1) {
  await page.goto(`/produk/${slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByLabel("Jumlah").fill(String(quantity));
  await page.getByRole("button", { name: "Tambah ke keranjang" }).click();
  await expect(page.getByText("Ditambahkan ke keranjang")).toBeVisible();
}

export async function fillShipping(page: Page, postalCode = "40115") {
  await page.getByLabel("Alamat", { exact: true }).fill("Jl. Mawar No. 1");
  await page.getByLabel("Kota").fill("Bandung");
  await page.getByLabel("Provinsi").fill("Jawa Barat");
  await page.getByLabel("Kode pos").fill(postalCode);
}

export async function fillBuyer(page: Page, buyer: { name: string; email: string; phone: string }) {
  await page.getByLabel("Nama", { exact: true }).fill(buyer.name);
  await page.getByLabel("Email").fill(buyer.email);
  await page.getByLabel("Telepon").fill(buyer.phone);
}

export async function signUp(
  page: Page,
  user: { name: string; email: string; phone: string; password: string },
) {
  await page.goto("/daftar");
  await page.getByLabel("Nama", { exact: true }).fill(user.name);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Telepon").fill(user.phone);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByLabel("Konfirmasi password").fill(user.password);
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await expect(page.getByTestId("account-menu")).toBeVisible();
}
