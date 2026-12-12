import { expect, test } from "@playwright/test";
import { addToCart } from "./helpers/ui";

test("keranjang: tambah, ubah jumlah, hapus, bertahan saat reload", async ({ page }) => {
  await addToCart(page, "KURSI-001", 2);
  await expect(page.getByRole("button", { name: "Cart, 2 items" })).toBeVisible();

  await page.getByRole("button", { name: "Cart, 2 items" }).click();
  await expect(page.getByRole("heading", { name: "Your Bag (2)" })).toBeVisible();
  await page.getByRole("button", { name: /Increase quantity of Kursi Gamma/ }).click();
  await expect(page.getByRole("heading", { name: "Your Bag (3)" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Proceed to Checkout" })).toBeVisible();
  // Janji gratis ongkir sudah dihapus dari drawer (K32).
  await expect(page.getByRole("dialog", { name: "Your Bag" })).not.toContainText("complimentary");

  await page.reload();
  await expect(page.getByRole("button", { name: "Cart, 3 items" })).toBeVisible();

  await page.getByRole("button", { name: "Cart, 3 items" }).click();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Your bag is quiet for now.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Proceed to Checkout" })).toHaveCount(0);
});

test("keranjang disimpan di localStorage dengan kunci 08", async ({ page }) => {
  await addToCart(page, "SOFA-001");
  await expect(page.getByRole("button", { name: "Cart, 1 item", exact: true })).toBeVisible();
  const stored = await page.evaluate(() => window.localStorage.getItem("khena.cart.v1"));
  expect(stored).toContain("SOFA-001");
});

test("URL lama /keranjang membuka drawer keranjang", async ({ page }) => {
  await page.goto("/keranjang");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Your Bag (0)" })).toBeVisible();
});

test("Make It Yours menambah ke keranjang dan membuka drawer", async ({ page }) => {
  await page.goto("/product/SOFA-001");
  await page.getByRole("button", { name: "Make It Yours" }).click();
  await expect(page.getByRole("heading", { name: "Your Bag (1)" })).toBeVisible();
});

test("guest wishlist membuka drawer akun", async ({ page }) => {
  await page.goto("/product/SOFA-001");
  await page
    .getByRole("button", { name: /Save .* to wishlist/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "Welcome to Khena" })).toBeVisible();
});
