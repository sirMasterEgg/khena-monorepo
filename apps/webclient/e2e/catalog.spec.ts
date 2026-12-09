import { expect, test } from "@playwright/test";

test("beranda menampilkan produk published tanpa draft", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("product-card")).toHaveCount(3);
  await expect(page.getByText("Sofa Alpha")).toBeVisible();
  await expect(page.getByText("Meja Beta")).toBeVisible();
  await expect(page.getByText("Kursi Gamma")).toBeVisible();
  await expect(page.getByText("Lemari Delta")).toHaveCount(0);
});

test("filter kategori, pencarian, dan urutan harga", async ({ page }) => {
  await page.goto("/produk?kategori=sofa");
  await expect(page.getByTestId("result-count")).toHaveText("1 produk");

  await page.goto("/produk?q=meja");
  await expect(page.getByTestId("result-count")).toHaveText("1 produk");
  await expect(page.getByText("Meja Beta")).toBeVisible();

  await page.goto("/produk?urut=harga-terendah");
  await expect(page.getByTestId("product-card")).toHaveCount(3);
  await expect(page.getByTestId("product-card").locator("h3")).toHaveText([
    "Kursi Gamma",
    "Meja Beta",
    "Sofa Alpha",
  ]);
});

test("detail Sofa Alpha: varian Putih stok habis dan tombol nonaktif", async ({ page }) => {
  await page.goto("/produk/sofa-alpha");
  await expect(page.getByRole("heading", { level: 1, name: "Sofa Alpha" })).toBeVisible();
  const priceBefore = await page.getByTestId("variant-price").textContent();
  await page.getByRole("button", { name: "Putih" }).click();
  await expect(page.getByTestId("stock-label")).toHaveText("Stok habis");
  await expect(page.getByRole("button", { name: "Tambah ke keranjang" })).toBeDisabled();
  expect(priceBefore).toBeTruthy();
});

test("detail Kursi Gamma tidak punya varian Oak (tersembunyi)", async ({ page }) => {
  await page.goto("/produk/kursi-gamma");
  await expect(page.getByRole("heading", { level: 1, name: "Kursi Gamma" })).toBeVisible();
  await expect(page.locator("fieldset button")).toHaveText(["Hitam"]);
});

test("slug tidak ada menampilkan 404", async ({ page }) => {
  await page.goto("/produk/tidak-ada");
  await expect(page.getByTestId("not-found")).toBeVisible();
});
