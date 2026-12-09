import { expect, test } from "@playwright/test";
import { addToCart } from "./helpers/ui";

test("keranjang: tambah, ubah jumlah, hapus, bertahan saat reload", async ({ page }) => {
  await addToCart(page, "kursi-gamma", 2);
  await expect(page.getByTestId("cart-count")).toHaveText("2");

  await page.goto("/keranjang");
  await expect(page.getByTestId("cart-line")).toHaveCount(1);
  await page.getByRole("button", { name: "Tambah Kursi Gamma" }).click();
  await expect(page.getByLabel("Jumlah Kursi Gamma")).toHaveText("3");
  await expect(page.getByRole("link", { name: "Lanjut ke checkout" })).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Jumlah Kursi Gamma")).toHaveText("3");

  await page.getByRole("button", { name: "Hapus" }).click();
  await expect(page.getByText("Keranjang Anda kosong.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Lanjut ke checkout" })).toHaveCount(0);
});
