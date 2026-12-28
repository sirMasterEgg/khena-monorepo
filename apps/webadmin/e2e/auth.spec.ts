import { expect, test } from "@playwright/test";
import { login, loginAsOwner, OWNER } from "./helpers/auth";

test("login dengan password salah menampilkan pesan error", async ({ page }) => {
  await login(page, OWNER.email, "passwordsalah1");
  await expect(page.getByText("invalid credentials")).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in/);
});

test("login benar menampilkan beranda dan nama admin, logout kembali ke login", async ({
  page,
}) => {
  await loginAsOwner(page);
  await expect(
    page.getByRole("heading", { name: /Good (morning|afternoon|evening)/ }),
  ).toBeVisible();
  await page.getByTestId("admin-name").click();
  await page.getByRole("menuitem", { name: "Logout" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
});

test("membuka halaman tanpa login diarahkan ke /sign-in?next=", async ({ page }) => {
  await page.goto("/products");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fproducts/);
  await page.getByLabel("Email Address").fill(OWNER.email);
  await page.getByLabel("Password", { exact: true }).fill(OWNER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/products$/, { timeout: 15_000 });
});
