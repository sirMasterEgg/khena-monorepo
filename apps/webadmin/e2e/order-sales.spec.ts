import { expect, type Page, test } from "@playwright/test";
import { createOrderViaApi, publicStock } from "./helpers/api";
import { loginAsOwner } from "./helpers/auth";

const SKU = "KURSI-001-BLK";

async function createCustomer(page: Page, name: string) {
  const stamp = Date.now();
  await page.goto("/customers");
  await page.getByRole("button", { name: "Add Customer" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Full name").fill(name);
  await dialog.getByLabel("Email").fill(`sales.${stamp}@example.com`);
  await dialog.getByLabel("Phone").fill(`08${String(stamp).slice(-10)}`);
  await dialog.getByRole("button", { name: "Add customer" }).click();
  await expect(page.getByText("Customer created")).toBeVisible();
}

async function fillForm(page: Page, customerName: string, quantity?: string) {
  await page.getByRole("button", { name: "Select customer" }).click();
  await page.getByRole("dialog").getByText(customerName).first().click();
  await page.getByLabel("Street / building / apartment *").fill("Jl. Melati No. 8");
  await page.getByRole("combobox", { name: "City *" }).fill("Bandung");
  await page.getByRole("combobox", { name: "Province *" }).fill("Jawa Barat");
  await page.getByLabel("Post code *").fill("40115");
  await page.getByPlaceholder("Select product").click();
  await page.getByRole("option", { name: new RegExp(SKU) }).click();
  if (quantity) {
    const itemRow = page.locator("div.mantine-Group-root").filter({
      has: page.getByPlaceholder("Select product"),
    });
    await itemRow.last().getByRole("textbox").first().fill(quantity);
  }
}

test("order sales: buat order memotong stok, lalu proses sampai selesai", async ({
  page,
  request,
}) => {
  await loginAsOwner(page);
  const customerName = "Sales Tester";
  await createCustomer(page, customerName);

  const before = await publicStock(request, "kursi-gamma", SKU);
  await page.goto("/order-sales");
  await fillForm(page, customerName);
  await page.getByRole("button", { name: /Create order/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/^SO-\d{6}-\d{4}$/)).toBeVisible();
  const invoice = (await dialog.getByText(/^SO-\d{6}-\d{4}$/).textContent()) ?? "";
  await dialog.getByRole("button", { name: "Close" }).click();
  expect(await publicStock(request, "kursi-gamma", SKU)).toBe(before - 1);

  // Order sales langsung paid, jadi bisa diproses dan dikirim.
  await page.goto("/orders");
  await page.getByPlaceholder("Search by invoice number or customer").fill(invoice);
  await page.getByRole("row", { name: new RegExp(invoice) }).click();
  await page.getByRole("button", { name: "Start processing" }).click();
  await expect(page.getByText("Status updated")).toBeVisible();
  await page.getByRole("button", { name: "Mark packed" }).click();
  await expect(page.getByText("1/1 packed")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Confirm & ship" }).click();
  await page.getByRole("dialog").getByLabel("Tracking number").fill("SO-RESI-1");
  await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
  await page.getByRole("button", { name: "Mark as complete" }).click();
  await expect(page.getByText("Order completed")).toBeVisible();
});

test("order sales: stok berubah setelah form terisi, server menolak dan tidak ada order dibuat", async ({
  page,
  request,
}) => {
  await loginAsOwner(page);
  const customerName = "Stock Tester";
  await createCustomer(page, customerName);

  const before = await publicStock(request, "kursi-gamma", SKU);
  await page.goto("/order-sales");
  // Form memuat stok saat ini, lalu stok dihabiskan sebagian lewat checkout publik.
  await fillForm(page, customerName, String(before));
  await createOrderViaApi(request, [{ sku: SKU, quantity: 1 }]);
  await page.getByRole("button", { name: /Create order/ }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await publicStock(request, "kursi-gamma", SKU)).toBe(before - 1);
});
