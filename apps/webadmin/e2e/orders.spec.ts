import { expect, type Locator, test } from "@playwright/test";
import { createOrderViaApi, payOrderViaWebhook, publicStock } from "./helpers/api";
import { loginAsOwner } from "./helpers/auth";

const SKU = "KURSI-001-BLK";

test("order paid: diproses, packing, kirim tanpa resi gagal, kirim dengan resi, selesai", async ({
  page,
  request,
}) => {
  const order = await createOrderViaApi(request, [{ sku: SKU, quantity: 1 }]);
  await payOrderViaWebhook(request, order.invoiceNumber, order.total);
  await loginAsOwner(page);

  await page.goto("/orders");
  await page.getByPlaceholder("Search by invoice number or customer").fill(order.invoiceNumber);
  const row = page.getByRole("row", { name: new RegExp(order.invoiceNumber) });
  await expect(row).toBeVisible();
  await row.click();
  await expect(page.getByRole("heading", { name: `Order #${order.invoiceNumber}` })).toBeVisible();

  // Pending -> processing, lalu tandai item packed.
  await page.getByRole("button", { name: "Start processing" }).click();
  await expect(page.getByText("Status updated")).toBeVisible();
  await page.getByRole("button", { name: "Mark packed" }).click();
  await expect(page.getByText("1/1 packed")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();

  // Kirim tanpa nomor resi ditolak validasi modal.
  await page.getByRole("button", { name: "Confirm & ship" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirm" }).click();
  await expect(dialog.getByText("Tracking number is required")).toBeVisible();

  // Dengan resi berhasil.
  await dialog.getByLabel("Tracking number").fill("JNE123456");
  await dialog.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Status updated").first()).toBeVisible();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Mark as complete" }).click();
  await expect(page.getByText("Order completed")).toBeVisible();
});

test("order belum dibayar hanya bisa dibatalkan dari daftar dan stok kembali", async ({
  page,
  request,
}) => {
  const before = await publicStock(request, "kursi-gamma", SKU);
  const order = await createOrderViaApi(request, [{ sku: SKU, quantity: 2 }]);
  expect(await publicStock(request, "kursi-gamma", SKU)).toBe(before - 2);
  await loginAsOwner(page);

  await page.goto("/orders");
  await page.getByPlaceholder("Search by invoice number or customer").fill(order.invoiceNumber);
  const row = page.getByRole("row", { name: new RegExp(order.invoiceNumber) });
  await expect(row).toBeVisible();
  await row.getByRole("button").last().click();
  // Order belum dibayar: tidak ada aksi proses/kirim, hanya batalkan.
  await expect(page.getByRole("menuitem", { name: "Start processing" })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Cancel order" }).click();
  await page.getByRole("button", { name: "Cancel order" }).last().click();
  await expect(page.getByText("Status updated")).toBeVisible();
  await expect(row.getByText("Cancelled")).toBeVisible();
  expect(await publicStock(request, "kursi-gamma", SKU)).toBe(before);
});

test("invoice tidak memuat catatan internal admin", async ({ page, request }) => {
  const order = await createOrderViaApi(request, [{ sku: SKU, quantity: 1 }]);
  await loginAsOwner(page);
  const internal = `Catatan internal ${Date.now()}`;

  await page.goto("/orders");
  await page.getByPlaceholder("Search by invoice number or customer").fill(order.invoiceNumber);
  const row = page.getByRole("row", { name: new RegExp(order.invoiceNumber) });
  await row.click();
  const notes = page.getByPlaceholder("Add an internal note about this order…");
  await notes.fill(internal);
  await notes.blur();
  await expect(page.getByText("Notes saved")).toBeVisible();

  await page.goto("/orders");
  await page.getByPlaceholder("Search by invoice number or customer").fill(order.invoiceNumber);
  await row.getByRole("button").last().click();
  await page.getByRole("menuitem", { name: "Print invoice" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Bill to")).toBeVisible();
  await expect(dialog.getByText(internal)).toHaveCount(0);
});

test("cetak invoice dan label dari menu baris", async ({ page, request }) => {
  const order = await createOrderViaApi(request, [{ sku: SKU, quantity: 1 }]);
  await loginAsOwner(page);

  await page.goto("/orders");
  await page.getByPlaceholder("Search by invoice number or customer").fill(order.invoiceNumber);
  const row = page.getByRole("row", { name: new RegExp(order.invoiceNumber) });
  await expect(row).toBeVisible();
  await row.getByRole("button").last().click();
  await page.getByRole("menuitem", { name: "Print invoice" }).click();
  await expect(page.getByRole("dialog").getByText(order.invoiceNumber).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await row.getByRole("button").last().click();
  await page.getByRole("menuitem", { name: "Print label" }).click();
  await expect(page.getByRole("dialog").getByText("Shipping label", { exact: true })).toBeVisible();
});

test("badge menu Orders sama dengan jumlah di tab Awaiting fulfilment", async ({
  page,
  request,
}) => {
  // Satu order processing supaya jumlah "awaiting" berbeda dari jumlah "pending".
  const order = await createOrderViaApi(request, [{ sku: SKU, quantity: 1 }]);
  await payOrderViaWebhook(request, order.invoiceNumber, order.total);
  await createOrderViaApi(request, [{ sku: SKU, quantity: 1 }]);
  await loginAsOwner(page);

  await page.goto("/orders");
  await page.getByPlaceholder("Search by invoice number or customer").fill(order.invoiceNumber);
  const row = page.getByRole("row", { name: new RegExp(order.invoiceNumber) });
  await row.getByRole("button").last().click();
  await page.getByRole("menuitem", { name: "Start processing" }).click();
  await expect(page.getByText("Status updated")).toBeVisible();

  const digits = async (locator: Locator) => (await locator.innerText()).replace(/\D/g, "");
  const tab = page.getByRole("tab", { name: /Awaiting fulfilment/ });
  const menu = page.getByRole("link", { name: /^Orders/ });
  await expect.poll(async () => (await digits(menu)) === (await digits(tab))).toBe(true);
  expect(Number(await digits(menu))).toBeGreaterThanOrEqual(2);
});
