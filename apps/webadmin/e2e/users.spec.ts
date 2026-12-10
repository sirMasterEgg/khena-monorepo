import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

test("role sistem dilindungi dan role kustom bisa dibuat serta dihapus", async ({ page }) => {
  const name = `E2E Role ${Date.now()}`;
  await loginAsOwner(page);
  await page.goto("/settings/users/roles");

  // Role sistem punya badge dan tidak punya menu aksi.
  await expect(page.getByText("System").first()).toBeVisible();

  await page.getByRole("button", { name: "Add Role" }).click();
  await page.getByLabel("Name").fill(name);
  await page.getByRole("checkbox", { name: "product.read", exact: true }).check();
  await page.getByRole("button", { name: "Create role" }).click();
  await expect(page.getByText("Role created")).toBeVisible();
  const row = page.getByRole("row", { name: new RegExp(name) });
  await expect(row).toBeVisible();

  await row.getByRole("button").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(row).toHaveCount(0);
});

test("redirect rute lama administrators dan roles", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/settings/administrators");
  await expect(page).toHaveURL(/\/settings\/users$/);
  await page.goto("/settings/roles");
  await expect(page).toHaveURL(/\/settings\/users\/roles$/);
});
