import { expect, type Page, test } from "@playwright/test";
import { choose, login, loginAsOwner } from "./helpers/auth";

async function menuOf(page: Page) {
  await page.locator("nav a").first().waitFor();
  return page.locator("nav a").allTextContents();
}

test("role terbatas: menu terbatas, /orders 403, tombol tambah produk tidak ada", async ({
  page,
  browser,
}) => {
  const tag = Date.now();
  const email = `staf${tag}@khena.local`;
  await loginAsOwner(page);

  await page.goto("/settings/roles");
  await page.getByRole("button", { name: "Tambah role" }).click();
  await page.getByLabel("Nama").fill(`E2E Staf Katalog ${tag}`);
  await page.getByRole("checkbox", { name: "category", exact: true }).check();
  await page.getByRole("checkbox", { name: "product.read", exact: true }).check();
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Role disimpan")).toBeVisible();

  await page.goto("/settings/administrators");
  await page.getByRole("button", { name: "Tambah administrator" }).click();
  await page.getByLabel("Nama").fill(`Staf ${tag}`);
  await page.getByLabel("Email").fill(email);
  await choose(page, "Role", `E2E Staf Katalog ${tag}`);
  await page.getByLabel("Password", { exact: true }).fill("rahasia123");
  await page.getByLabel("Konfirmasi password").fill("rahasia123");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Administrator disimpan")).toBeVisible();
  // Admin yang sedang login tidak bisa menghapus dirinya sendiri.
  await expect(page.getByLabel("Hapus Super Admin")).toHaveCount(0);

  const staffPage = await (await browser.newContext()).newPage();
  await login(staffPage, email, "rahasia123");
  await expect(staffPage.getByTestId("admin-name")).toHaveText(`Staf ${tag}`);
  expect(await menuOf(staffPage)).toEqual(["Beranda", "Kategori", "Produk"]);

  await staffPage.goto("/products");
  await expect(staffPage.getByRole("heading", { name: "Produk" })).toBeVisible();
  await expect(staffPage.getByRole("link", { name: "Tambah produk" })).toHaveCount(0);

  await staffPage.goto("/orders");
  await expect(staffPage.getByTestId("forbidden-page")).toBeVisible();
});
