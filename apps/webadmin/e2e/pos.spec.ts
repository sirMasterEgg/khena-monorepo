import { expect, test } from "@playwright/test";
import { publicStock } from "./helpers/api";
import { loginAsOwner } from "./helpers/auth";

const SKU = "KURSI-001-BLK";

test("pos: transaksi tunai berhasil dan memotong stok", async ({ page, request }) => {
  await loginAsOwner(page);
  const before = await publicStock(request, "kursi-gamma", SKU);
  await page.goto("/pos");
  await page.getByPlaceholder("Search product").fill(SKU);
  await page.getByText(SKU).first().click();
  await page.getByRole("button", { name: /^Charge/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cash" }).click();
  await expect(page.getByRole("dialog").getByText(/^POS-\d{6}-\d{4}$/)).toBeVisible();
  await expect(page.getByRole("dialog").getByText("Cashier: Super Admin")).toBeVisible();
  expect(await publicStock(request, "kursi-gamma", SKU)).toBe(before - 1);
});

test("pos: stok kedaluwarsa membuat transaksi gagal dengan pesan error", async ({
  page,
  request,
}) => {
  await loginAsOwner(page);
  await page.goto("/pos");
  await page.getByPlaceholder("Search product").fill(SKU);
  await page.getByText(SKU).first().click();

  // Habiskan stok lewat checkout publik setelah item masuk keranjang tidak praktis;
  // cukup naikkan kuantitas melebihi stok lewat API POS langsung.
  const stock = await publicStock(request, "kursi-gamma", SKU);
  const cartQty = page.getByRole("textbox").last();
  await cartQty.fill(String(stock + 50));
  await cartQty.blur();
  await page.getByRole("button", { name: /^Charge/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cash" }).click();
  await expect(page.getByText(/stock|stok/i).first()).toBeVisible();
});
