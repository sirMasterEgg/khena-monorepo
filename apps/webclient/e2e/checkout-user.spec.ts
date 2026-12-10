import { expect, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";
import { addToCart, fillCheckoutDetails, reviewOrder, signUp } from "./helpers/ui";

test("user login: data pembeli terisi otomatis, order muncul di akun dengan alamat", async ({
  page,
}) => {
  const user = { name: "Citra User", password: "abcd1234", ...uniqueIdentity("citra") };
  await signUp(page, user);
  await addToCart(page, "KURSI-001", 1);

  await page.goto("/checkout");
  await expect(page.getByLabel("Full Name")).toHaveValue(user.name);
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(user.email);
  await expect(page.getByLabel("Phone (WhatsApp)")).toHaveValue(user.phone);
  // Banner ajakan login hanya untuk tamu.
  await expect(page.getByText("Have an account?")).toHaveCount(0);

  await fillCheckoutDetails(page, user);
  await reviewOrder(page);
  const pay = page.getByRole("button", { name: "Continue to Payment" });
  await expect(pay).toBeEnabled({ timeout: 15_000 });
  await pay.click();

  await page.waitForURL(/\/checkout\/finish\?order_id=/);
  const invoice = new URL(page.url()).searchParams.get("order_id") ?? "";

  await page.goto("/account?tab=orders");
  const row = page.getByTestId("my-orders").getByRole("link", { name: new RegExp(invoice) });
  await expect(row).toBeVisible();
  await row.click();
  await expect(page.getByTestId("shipping-address")).toContainText("Jl. Mawar No. 1");
});

test("tamu melihat ajakan login di checkout dan membuka drawer akun", async ({ page }) => {
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await page.getByText("Sign In or Create Account").click();
  await expect(page.getByRole("heading", { name: "Welcome to Khena" })).toBeVisible();
});
