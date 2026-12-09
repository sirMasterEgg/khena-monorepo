import { expect, test } from "@playwright/test";
import { login, loginAsOwner, OWNER } from "./helpers/auth";

test("login dengan password salah menampilkan pesan error", async ({ page }) => {
  await login(page, OWNER.email, "passwordsalah1");
  await expect(page.getByTestId("login-error")).toHaveText("Email atau password salah");
  await expect(page).toHaveURL(/\/login/);
});

test("login benar menampilkan beranda dan nama admin, logout kembali ke login", async ({
  page,
}) => {
  await loginAsOwner(page);
  await expect(page.getByRole("heading", { name: "Halo, Super Admin" })).toBeVisible();
  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/login/);
});

test("membuka halaman tanpa login diarahkan ke /login?next=", async ({ page }) => {
  await page.goto("/products");
  await expect(page).toHaveURL(/\/login\?next=%2Fproducts/);
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password", { exact: true }).fill(OWNER.password);
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(/\/products$/);
});
