import { expect, type Page, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

/** Tambah satu varian ke item PO lewat picker dua langkah (produk lalu varian). */
async function addVariant(page: Page, productQuery: string, sku: string) {
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Product" }).click();
  await dialog.getByRole("combobox", { name: "Product" }).fill(productQuery);
  await page
    .getByRole("option", { name: new RegExp(productQuery) })
    .first()
    .click();
  await dialog.getByRole("combobox", { name: "Variant (SKU)" }).click();
  await page.getByRole("option", { name: sku, exact: true }).click();
  await dialog.getByRole("button", { name: "+ Add to items" }).click();
  await expect(dialog.getByText(sku, { exact: true })).toBeVisible();
}

/** Stok varian dari baris status di kartu "Adjust a single SKU". */
async function stockOf(page: Page, sku: string): Promise<number> {
  await page.goto("/stocks");
  await page.getByLabel("SKU", { exact: true }).fill(sku);
  const line = page.getByText(/ · \d+ in stock$/).first();
  await expect(line).toBeVisible();
  const text = (await line.textContent()) ?? "";
  const match = text.match(/(\d+) in stock$/);
  return Number(match?.[1] ?? Number.NaN);
}

test("purchasing: buat supplier, buat PO 2 item, terima -> stok bertambah", async ({ page }) => {
  await loginAsOwner(page);
  const supplierName = `E2E Supplier ${Date.now()}`;

  await page.goto("/purchasing/suppliers");
  await page.getByRole("button", { name: "Add supplier" }).first().click();
  await page.getByLabel("Supplier name").fill(supplierName);
  await page.getByLabel("Contact person").fill("Budi E2E");
  await page.getByRole("button", { name: "Add supplier" }).last().click();
  await expect(page.getByText("Supplier created")).toBeVisible();
  await expect(page.getByText(supplierName)).toBeVisible();

  const skuA = "SOFA-001-BLK";
  const skuB = "SOFA-001-WHT";
  const beforeA = await stockOf(page, skuA);

  await page.goto("/purchasing");
  await page.getByRole("button", { name: "New purchase order" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Supplier" }).click();
  await page.getByRole("option", { name: supplierName }).click();
  await addVariant(page, "Sofa Alpha", skuA);
  await addVariant(page, "Sofa Alpha", skuB);
  await dialog
    .getByRole("row", { name: new RegExp(skuA) })
    .getByRole("textbox")
    .first()
    .fill("5");
  await dialog.getByRole("button", { name: "Mark as ordered" }).click();
  await expect(page.getByText("Purchase order created")).toBeVisible();

  // Buka PO yang baru dibuat (terbaru di atas) lalu terima.
  await page
    .getByRole("row", { name: new RegExp(supplierName) })
    .first()
    .click();
  await expect(dialog.getByText(/^PO-\d{6}-\d{4}$/)).toBeVisible();
  await dialog.getByRole("button", { name: "Receive & add stock" }).click();
  await page.getByRole("button", { name: "Receive", exact: true }).click();
  await expect(page.getByText("Purchase order received — stock increased")).toBeVisible();

  expect(await stockOf(page, skuA)).toBe(beforeA + 5);
});

test("purchasing: PO draft tanpa item bisa disimpan lalu dihapus; PO tanpa item tidak bisa di-order", async ({
  page,
}) => {
  await loginAsOwner(page);
  const supplierName = `E2E Supplier Draft ${Date.now()}`;
  await page.goto("/purchasing/suppliers");
  await page.getByRole("button", { name: "Add supplier" }).first().click();
  await page.getByLabel("Supplier name").fill(supplierName);
  await page.getByRole("button", { name: "Add supplier" }).last().click();
  await expect(page.getByText("Supplier created")).toBeVisible();

  await page.goto("/purchasing");
  await page.getByRole("button", { name: "New purchase order" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Supplier" }).click();
  await page.getByRole("option", { name: supplierName }).click();
  await dialog.getByRole("button", { name: "Mark as ordered" }).click();
  await expect(dialog.getByText("At least 1 item is required before ordering")).toBeVisible();
  await dialog.getByRole("button", { name: "Save as draft" }).click();
  await expect(page.getByText("Draft saved")).toBeVisible();

  const row = page.getByRole("row", { name: new RegExp(supplierName) }).first();
  await expect(row).toContainText("Draft");
  await row.getByRole("button", { name: "Delete purchase order" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Purchase order deleted")).toBeVisible();
});

test("purchasing: hapus supplier yang masih punya PO ditolak", async ({ page }) => {
  await loginAsOwner(page);
  const supplierName = `E2E Supplier Bound ${Date.now()}`;
  await page.goto("/purchasing/suppliers");
  await page.getByRole("button", { name: "Add supplier" }).first().click();
  await page.getByLabel("Supplier name").fill(supplierName);
  await page.getByRole("button", { name: "Add supplier" }).last().click();
  await expect(page.getByText("Supplier created")).toBeVisible();

  await page.goto("/purchasing");
  await page.getByRole("button", { name: "New purchase order" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Supplier" }).click();
  await page.getByRole("option", { name: supplierName }).click();
  await dialog.getByRole("button", { name: "Save as draft" }).click();
  await expect(page.getByText("Draft saved")).toBeVisible();

  await page.goto("/purchasing/suppliers");
  const row = page.getByRole("row", { name: new RegExp(supplierName) });
  await row.getByRole("button", { name: "Delete supplier" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(
    page.getByText("This supplier still has purchase orders. Delete or cancel them first."),
  ).toBeVisible();
});
