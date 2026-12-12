import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

const SKU = "LEMARI-001-STD";

test("stocks: tambah stok satu SKU lalu tercatat di aktivitas", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/stocks");
  await page.getByLabel("SKU", { exact: true }).fill(SKU);
  await expect(page.getByText(/in stock$/).first()).toBeVisible();
  await page.getByLabel("Change").fill("3");
  await page.getByRole("combobox", { name: "Reason" }).fill("E2E restock");
  await page.getByRole("button", { name: "Apply update" }).click();
  await expect(page.getByText("Stock updated")).toBeVisible();
  await expect(page.getByText("Variants out of stock")).toBeVisible();
  await expect(page.getByText("Variants running low")).toBeVisible();
  await expect(page.getByText("E2E restock").first()).toBeVisible();
  // Kolom "By" menampilkan nama pelaku, bukan string actor kolom audit.
  await expect(page.getByRole("cell", { name: "Super Admin" }).first()).toBeVisible();
  await expect(page.getByText(/^(admin|user):/)).toHaveCount(0);
});

test("stocks: kurangi stok melebihi persediaan ditolak", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/stocks");
  await page.getByRole("button", { name: "Stock out (−)" }).click();
  await page.getByLabel("SKU", { exact: true }).fill(SKU);
  await page.getByLabel("Change").fill("99999");
  await page.getByRole("combobox", { name: "Reason" }).fill("E2E too many");
  await page.getByRole("button", { name: "Apply update" }).click();
  await expect(page.getByText(`Insufficient stock for ${SKU}.`)).toBeVisible();
});

test("stocks: SKU tidak dikenal menampilkan peringatan", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/stocks");
  await page.getByLabel("SKU", { exact: true }).fill("NOPE-404");
  await expect(page.getByText("No product with that SKU yet")).toBeVisible();
});

test("stocks: import CSV campuran menampilkan baris sukses dan gagal", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/stocks");
  await page.getByRole("button", { name: "Import CSV" }).click();
  await page
    .getByRole("dialog")
    .locator('input[type="file"]')
    .setInputFiles({
      name: "adjust.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        `sku,adjustment_type,quantity,reason\n${SKU},in,2,E2E csv\nNOPE-404,in,1,x\n`,
      ),
    });
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(page.getByText("1 succeeded, 1 failed out of 2 total")).toBeVisible();
  await expect(page.getByRole("dialog").getByText("NOPE-404")).toBeVisible();
});
