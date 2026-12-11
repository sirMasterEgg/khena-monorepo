import { expect, type Page, test } from "@playwright/test";
import { login, loginAsOwner, OWNER } from "./helpers/auth";

const NEW_PASSWORD = "passwordbaru456";

async function openAccountMenu(page: Page) {
  await page.getByTestId("admin-name").click();
}

async function signOut(page: Page) {
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Logout" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
}

async function saveName(page: Page, name: string) {
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByTestId("admin-name")).toHaveText(name);
}

async function changePassword(page: Page, current: string, next: string) {
  await page.getByLabel("Current password", { exact: true }).fill(current);
  await page.getByLabel("New password", { exact: true }).fill(next);
  await page.getByLabel("Confirm new password", { exact: true }).fill(next);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Password changed").last()).toBeVisible();
}

test("ubah nama langsung terlihat di header tanpa reload, email dan role read-only", async ({
  page,
}) => {
  await loginAsOwner(page);
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Profile" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByLabel("Email", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();

  // Muat ulang halaman memicu event load; nama di header harus berubah tanpa itu.
  let reloads = 0;
  page.on("load", () => {
    reloads += 1;
  });
  await saveName(page, "Super Admin Baru");
  await expect(page.getByText("Profile updated")).toBeVisible();
  await saveName(page, "Super Admin");
  expect(reloads).toBe(0);

  await page.getByLabel("Name", { exact: true }).fill("A");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Name must be at least 2 characters")).toBeVisible();
});

test("ganti password lalu login ulang dengan password baru, lalu dikembalikan", async ({
  page,
}) => {
  await loginAsOwner(page);
  await page.goto("/profile");
  await page.getByLabel("Current password", { exact: true }).fill("passwordsalah1");
  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Confirm new password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Current password is incorrect.")).toBeVisible();

  await changePassword(page, OWNER.password, NEW_PASSWORD);
  await signOut(page);
  await login(page, OWNER.email, NEW_PASSWORD);
  await expect(page.getByTestId("admin-name")).toHaveText("Super Admin");

  await page.goto("/profile");
  await changePassword(page, NEW_PASSWORD, OWNER.password);
  await signOut(page);
  await loginAsOwner(page);
});

test("menu Users and Roles membuka tab users dan rute password lama diarahkan", async ({
  page,
}) => {
  await loginAsOwner(page);
  await openAccountMenu(page);
  await expect(page.getByRole("menuitem", { name: "Change Password" })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Users and Roles" }).click();
  await expect(page).toHaveURL(/\/settings\/users$/);

  await page.goto("/account/password");
  await expect(page).toHaveURL(/\/profile$/);
});
