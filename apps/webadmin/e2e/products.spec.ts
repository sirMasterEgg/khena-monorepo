import path from "node:path";
import { expect, test } from "@playwright/test";
import { choose, loginAsOwner } from "./helpers/auth";

const fixture = (name: string) => path.join(import.meta.dirname, "fixtures", name);

test("produk: tambah, validasi SKU, stok, riwayat, dan upload gambar", async ({ page }) => {
  await loginAsOwner(page);
  const tag = Date.now();
  const name = `E2E Produk ${tag}`;
  const base = `E2E${tag}`;

  await page.goto("/products/new");
  await page.getByLabel("Nama produk").fill(name);
  await page.getByLabel("Base SKU").fill(base);
  await choose(page, "Kategori", "Kursi");
  await page.getByLabel("Berat (gram)").fill("5000");
  await page.getByLabel("SKU varian").first().fill(`${base}-A`);
  await page.getByLabel("Harga (Rp)").first().fill("100000");
  await page.getByLabel("Stok awal").first().fill("5");
  await page.getByRole("button", { name: "Tambah varian" }).click();
  await page.getByLabel("SKU varian").nth(1).fill("SALAH-B");
  await page.getByLabel("Harga (Rp)").nth(1).fill("200000");
  await page.getByRole("button", { name: "Simpan produk" }).click();
  await expect(page.getByText(/SKU harus diawali/)).toBeVisible();

  await page.getByLabel("SKU varian").nth(1).fill(`${base}-B`);
  await page.getByRole("button", { name: "Simpan produk" }).click();
  await expect(page).toHaveURL(/\/products\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name })).toBeVisible();

  await page.getByRole("tab", { name: "Varian" }).click();
  const row = page.getByRole("row", { name: new RegExp(`${base}-A`) });
  await expect(row).toContainText("5");

  await row.getByRole("button", { name: "Atur stok" }).click();
  await page.getByLabel(/Perubahan/).fill("-999");
  await page.getByLabel("Catatan").fill("uji terlalu banyak");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText(`Stok tidak mencukupi untuk ${base}-A.`)).toBeVisible();

  await page.getByLabel(/Perubahan/).fill("3");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Stok diperbarui")).toBeVisible();
  await expect(row).toContainText("8");

  await row.getByRole("button", { name: `Riwayat ${base}-A` }).click();
  await expect(page.getByRole("dialog").getByText("Penyesuaian")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("tab", { name: "Gambar" }).click();
  await page.locator('input[type="file"]').setInputFiles(fixture("chair.png"));
  await page.getByRole("button", { name: "Unggah", exact: true }).click();
  await expect(page.getByText("Gambar diunggah")).toBeVisible();
  await expect(page.getByTestId("product-image")).toHaveCount(1);

  await page.locator('input[type="file"]').setInputFiles(fixture("fake-image.png"));
  await page.getByRole("button", { name: "Unggah", exact: true }).click();
  await expect(page.getByText("Format file harus JPG, PNG, atau WebP.")).toBeVisible();
});
