import { expect, type Page, test } from "@playwright/test";
import { login, loginAsOwner } from "./helpers/auth";

async function menuOf(page: Page) {
  await page.locator("nav .mantine-NavLink-label").first().waitFor();
  return page.locator("nav .mantine-NavLink-label").allTextContents();
}

test("role terbatas: menu terbatas, /orders 403, tombol tambah produk tidak ada", async ({
  page,
  browser,
}) => {
  const tag = Date.now();
  const email = `staf${tag}@khena.local`;
  await loginAsOwner(page);

  await page.goto("/settings/roles");
  await page.getByRole("button", { name: "Add Role" }).click();
  await page.getByLabel("Name").fill(`E2E Staf Katalog ${tag}`);
  await page.getByRole("checkbox", { name: "category (all)", exact: true }).check();
  await page.getByRole("checkbox", { name: "product.read", exact: true }).check();
  await page.getByRole("button", { name: "Create role" }).click();
  await expect(page.getByText("Role created")).toBeVisible();

  await page.goto("/settings/users");
  await page.getByRole("button", { name: "Add User" }).click();
  await page.getByLabel("Name").fill(`Staf ${tag}`);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("dialog").getByRole("combobox", { name: "Role" }).click();
  await page.getByRole("option", { name: `E2E Staf Katalog ${tag}`, exact: true }).click();
  await page
    .getByRole("dialog")
    .getByLabel(/^Password/)
    .fill("rahasia123");
  await page.getByRole("button", { name: "Create user" }).click();
  await expect(page.getByText("User created")).toBeVisible();

  const staffPage = await (await browser.newContext()).newPage();
  await login(staffPage, email, "rahasia123");
  await expect(staffPage.getByTestId("admin-name")).toHaveText(`Staf ${tag}`);
  const menu = await menuOf(staffPage);
  expect(menu).toContain("Categories");
  expect(menu).toContain("Products");
  for (const hidden of ["Orders", "Color", "Stocks", "Departments & Types"]) {
    expect(menu).not.toContain(hidden);
  }

  await staffPage.goto("/products");
  await expect(staffPage.getByRole("heading", { name: "Products", exact: true })).toBeVisible();
  await expect(staffPage.getByRole("button", { name: "Add New Product" })).toHaveCount(0);

  await staffPage.goto("/orders");
  await expect(staffPage.getByTestId("forbidden-page")).toBeVisible();

  // Tanpa administrator.read dan role.read: menu akun tidak punya "Users and Roles".
  await staffPage.getByTestId("admin-name").click();
  await expect(staffPage.getByRole("menuitem", { name: "Profile" })).toBeVisible();
  await expect(staffPage.getByRole("menuitem", { name: "Users and Roles" })).toHaveCount(0);
  await staffPage.keyboard.press("Escape");

  // Tanpa administrator.read dan role.read: Settings tetap ada, tab Users/Roles tidak.
  expect(menu).toContain("Settings");
  await staffPage.goto("/settings/general");
  await expect(staffPage.getByRole("tab", { name: "General" })).toBeVisible();
  await expect(staffPage.getByRole("tab", { name: /^Users/ })).toHaveCount(0);
  await expect(staffPage.getByRole("tab", { name: /^Roles/ })).toHaveCount(0);
  await staffPage.goto("/settings/users");
  await expect(staffPage).toHaveURL(/\/forbidden$/);
  await expect(staffPage.getByTestId("forbidden-page")).toBeVisible();
});
