import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

test("CRUD kategori, konflik slug, dan hapus kategori yang punya produk", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/categories");
  const name = `E2E Kategori ${Date.now()}`;

  await page.getByRole("button", { name: "Tambah kategori" }).click();
  await page.getByLabel("Nama").fill(name);
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Kategori disimpan")).toBeVisible();
  await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();

  // Slug duplikat → pesan konflik.
  await page.getByRole("button", { name: "Tambah kategori" }).click();
  await page.getByLabel("Nama").fill(name);
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText(/Data sudah ada: slug already exists/)).toBeVisible();
  await page.getByRole("button", { name: "Batal" }).click();

  // Ubah nama.
  await page.getByLabel(`Ubah ${name}`, { exact: true }).click();
  await page.getByLabel("Nama").fill(`${name} Baru`);
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByRole("cell", { name: `${name} Baru`, exact: true })).toBeVisible();

  // Hapus kategori yang masih punya produk (Sofa, dari seed).
  await page.getByPlaceholder("Cari nama").fill("Sofa");
  await page.getByLabel("Hapus Sofa", { exact: true }).click();
  await page.getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(page.getByText("Kategori masih memiliki produk.")).toBeVisible();

  // Hapus kategori kosong.
  await page.getByPlaceholder("Cari nama").fill(`${name} Baru`);
  await page.getByLabel(`Hapus ${name} Baru`, { exact: true }).click();
  await page.getByRole("button", { name: "Hapus", exact: true }).click();
  await expect(page.getByText("Kategori dihapus")).toBeVisible();
  await expect(page.getByRole("cell", { name: `${name} Baru`, exact: true })).toHaveCount(0);
});
