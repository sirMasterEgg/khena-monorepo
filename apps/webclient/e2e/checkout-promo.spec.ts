import { expect, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";
import { addToCart, fillCheckoutDetails, reviewOrder } from "./helpers/ui";

// PROMO10 (10% semua produk) berasal dari seed --sample backend.

test("promo persentase: potongan tampil di ringkasan dan dipakai saat checkout", async ({
  page,
}) => {
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Promo Tamu", ...uniqueIdentity("promo") });
  await reviewOrder(page);

  await page.getByLabel("Promo Code").fill("promo10");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("Promo (PROMO10)")).toBeVisible();

  const pay = page.getByRole("button", { name: "Continue to Payment" });
  await expect(pay).toBeEnabled({ timeout: 15_000 });
  await pay.click();
  await page.waitForURL(/\/checkout\/finish\?order_id=/);
  const invoice = new URL(page.url()).searchParams.get("order_id") ?? "";

  // Order tercatat dengan potongan promo (detail lewat bookmark perangkat ini).
  await page.getByRole("link", { name: "VIEW YOUR ORDER" }).click();
  await expect(page.getByRole("heading", { level: 1, name: invoice })).toBeVisible();
  await expect(page.getByText("Discount")).toBeVisible();
});

test("kode promo tidak dikenal menampilkan pesan dan tidak mengubah total", async ({ page }) => {
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Promo Salah", ...uniqueIdentity("nopromo") });
  await reviewOrder(page);

  await page.getByLabel("Promo Code").fill("TIDAKADA");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("This promo code doesn't exist.")).toBeVisible();
  await expect(page.getByText("Promo (")).toHaveCount(0);
});

test("mengubah isi keranjang membatalkan promo yang sudah diterapkan", async ({ page }) => {
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Promo Ubah", ...uniqueIdentity("ubah") });
  await reviewOrder(page);
  await page.getByLabel("Promo Code").fill("PROMO10");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("Promo (PROMO10)")).toBeVisible();

  await page.getByRole("button", { name: /^Bag/ }).click();
  await page.getByRole("button", { name: /Increase quantity of Kursi Gamma/ }).click();
  await expect(page.getByText("Your bag changed — please apply the code again.")).toBeVisible();
});
