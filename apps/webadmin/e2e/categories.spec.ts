import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

/** Isi editor kategori: nama + room type pertama yang tersedia. */
async function fillEditor(page: import("@playwright/test").Page, name: string) {
  await page.getByLabel("Category name").fill(name);
  await page.getByPlaceholder("Select room type").click();
  await page.getByRole("option").first().click();
}

async function searchCategory(page: import("@playwright/test").Page, name: string) {
  await page.getByPlaceholder("Search categories...").fill(name);
  await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
}

test("CRUD kategori, konflik slug, dan hapus kategori yang punya produk", async ({ page }) => {
  await loginAsOwner(page);
  const name = `E2E Kategori ${Date.now()}`;

  // Buat.
  await page.goto("/categories");
  await page.getByRole("button", { name: "Add Category" }).click();
  await expect(page).toHaveURL(/\/categories\/new$/);
  await fillEditor(page, name);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Category created")).toBeVisible();
  await expect(page).toHaveURL(/\/categories$/);
  await searchCategory(page, name);

  // Slug duplikat → pesan konflik, tetap di editor.
  await page.getByRole("button", { name: "Add Category" }).click();
  await fillEditor(page, name);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/Already exists: slug already exists/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();

  // Ubah nama lewat editor.
  await searchCategory(page, name);
  await page.getByRole("cell", { name, exact: true }).click();
  await expect(page).toHaveURL(/\/categories\/.+\/edit$/);
  await expect(page.getByText("Update this category's details and visibility.")).toBeVisible();
  await page.getByLabel("Category name").fill(`${name} Baru`);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Category updated")).toBeVisible();
  await searchCategory(page, `${name} Baru`);

  // Hapus kategori yang masih punya produk (Sofa, dari seed).
  await page.getByPlaceholder("Search categories...").fill("Sofa");
  await page.getByLabel("Category menu Sofa", { exact: true }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("This category still has products.")).toBeVisible();

  // Hapus kategori kosong.
  await page.getByPlaceholder("Search categories...").fill(`${name} Baru`);
  await page.getByLabel(`Category menu ${name} Baru`, { exact: true }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Category deleted")).toBeVisible();
  await expect(page.getByRole("cell", { name: `${name} Baru`, exact: true })).toHaveCount(0);
});

test("validasi form kategori menampilkan error tanpa memanggil API", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/categories/new");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Category name is required")).toBeVisible();
  await expect(page.getByText("Room type is required")).toBeVisible();
});
