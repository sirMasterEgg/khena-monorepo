import { expect, test } from "@playwright/test";
import { createOrderViaApi, payOrderViaWebhook, publicStock } from "./helpers/api";
import { choose, loginAsOwner } from "./helpers/auth";

const SKU = "KURSI-001-BLK";

test("order paid: daftar menampilkan Lunas, status berjalan sampai Selesai", async ({
  page,
  request,
}) => {
  const order = await createOrderViaApi(request, [{ sku: SKU, quantity: 1 }]);
  await payOrderViaWebhook(request, order.invoiceNumber, order.total);
  await loginAsOwner(page);

  await page.goto(`/orders?search=${order.invoiceNumber}`);
  const row = page.getByRole("row", { name: new RegExp(order.invoiceNumber) });
  await expect(row).toContainText("Lunas");
  await page.getByRole("link", { name: order.invoiceNumber }).click();
  await expect(page.getByRole("heading", { name: order.invoiceNumber })).toBeVisible();

  await choose(page, "Ubah status ke", "Diproses");
  await page.getByRole("button", { name: "Simpan status" }).click();
  await expect(page.getByText("Status order diperbarui")).toBeVisible();

  await choose(page, "Ubah status ke", "Dikirim");
  await page.getByRole("button", { name: "Simpan status" }).click();
  await expect(page.getByText("Nomor resi wajib diisi untuk status Dikirim.")).toBeVisible();
  await page.getByLabel("Nomor resi").fill("JNE123456");
  await page.getByRole("button", { name: "Simpan status" }).click();
  await expect(page.getByText("JNE123456").first()).toBeVisible();

  await choose(page, "Ubah status ke", "Selesai");
  await page.getByRole("button", { name: "Simpan status" }).click();
  await expect(page.getByText("Status order sudah final.")).toBeVisible();
});

test("order belum dibayar hanya bisa dibatalkan dan stok kembali", async ({ page, request }) => {
  const before = await publicStock(request, "kursi-gamma", SKU);
  const order = await createOrderViaApi(request, [{ sku: SKU, quantity: 2 }]);
  expect(await publicStock(request, "kursi-gamma", SKU)).toBe(before - 2);
  await loginAsOwner(page);

  await page.goto(`/orders?search=${order.invoiceNumber}`);
  await page.getByRole("link", { name: order.invoiceNumber }).click();
  await page.getByRole("combobox", { name: "Ubah status ke" }).click();
  await expect(page.getByRole("option")).toHaveText(["Dibatalkan"]);
  await page.getByRole("option", { name: "Dibatalkan" }).click();
  await page.getByRole("button", { name: "Simpan status" }).click();
  await expect(page.getByText(/Stok akan dikembalikan/)).toBeVisible();
  await page.getByRole("button", { name: "Batalkan order" }).click();
  await expect(page.getByText("Status order diperbarui")).toBeVisible();
  expect(await publicStock(request, "kursi-gamma", SKU)).toBe(before);
});
