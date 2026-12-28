import { expect, type Page } from "@playwright/test";

export const OWNER = { email: "admin@khena.local", password: "password123" };

export async function login(page: Page, email: string, password: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email Address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  // Verifikasi Turnstile berjalan sekitar 2 detik sebelum request login dikirim.
  const response = page.waitForResponse((r) => r.url().endsWith("/admin/auth/sign-in/email"), {
    timeout: 15_000,
  });
  await page.getByRole("button", { name: "Sign in" }).click();
  await response;
}

export async function loginAsOwner(page: Page) {
  await login(page, OWNER.email, OWNER.password);
  await expect(page.getByTestId("admin-name")).toHaveText("Super Admin");
}

/** Pilih opsi di Select Mantine berdasarkan nama label. */
export async function choose(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}
