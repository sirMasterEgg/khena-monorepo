import { expect, test } from "@playwright/test";

// Data contoh dari seed backend (reset-test-db): Sofa Alpha, Meja Beta, Kursi Gamma (published),
// Lemari Delta (draft), koleksi "Signature".

test("shop menampilkan produk published tanpa draft", async ({ page }) => {
  await page.goto("/shop");
  await expect(page.getByRole("heading", { level: 1, name: "Every Piece" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Sofa Alpha/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Meja Beta/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Kursi Gamma/ })).toBeVisible();
  await expect(page.getByText("Lemari Delta")).toHaveCount(0);
});

test("filter kategori lewat chip menyaring produk dan mengganti judul", async ({ page }) => {
  await page.goto("/shop");
  await page.getByRole("button", { name: "Sofa", exact: true }).click();
  await expect(page).toHaveURL(/category=sofa/);
  await expect(page.getByRole("heading", { level: 1, name: "Sofa" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Sofa Alpha/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Meja Beta/ })).toHaveCount(0);
});

test("filter tanpa hasil menampilkan pesan kosong", async ({ page }) => {
  await page.goto("/shop?category=tidak-ada");
  await expect(page.getByText("No pieces match this filter.")).toBeVisible();
});

test("kartu produk menaut ke halaman detail berdasarkan SKU", async ({ page }) => {
  await page.goto("/shop");
  await expect(page.getByRole("link", { name: /Sofa Alpha/ })).toHaveAttribute(
    "href",
    "/product/SOFA-001",
  );
});

test("urutan harga: opsi sort mengubah query dan urutan kartu", async ({ page }) => {
  await page.goto("/shop");
  await page.getByRole("combobox").selectOption("price-asc");
  await expect(page).toHaveURL(/sort=price-asc/);
  // Termurah dulu: Kursi Gamma (750.000), lalu Meja Beta, lalu Sofa Alpha.
  const cards = page.locator("a[href^='/product/']");
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toContainText("Kursi Gamma");
  await expect(cards.last()).toContainText("Sofa Alpha");
});

test("categories menampilkan kategori published beserta jumlah produk", async ({ page }) => {
  await page.goto("/categories");
  await expect(page.getByRole("heading", { level: 1, name: "Categories" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Sofa/ })).toHaveAttribute(
    "href",
    "/shop?category=sofa",
  );
  await expect(page.getByText("1 Piece", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Lemari")).toHaveCount(0);
});

test("collections menampilkan koleksi published dan menautkannya ke shop", async ({ page }) => {
  await page.goto("/collections");
  await expect(
    page.getByRole("heading", { level: 1, name: "Signature Collections" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: /Signature/ })
    .first()
    .click();
  await expect(page).toHaveURL(/collection=signature/);
});

test("landing memuat konten CMS dari seed", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /collection/i }).first()).toBeVisible();
});

test("URL lama /produk dialihkan ke /shop", async ({ page }) => {
  await page.goto("/produk");
  await expect(page).toHaveURL(/\/shop$/);
});
