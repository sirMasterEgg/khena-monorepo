import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

test("customers: tambah, ubah, email duplikat ditolak, export CSV", async ({ page }) => {
  await loginAsOwner(page);
  const stamp = Date.now();
  const email = `e2e.${stamp}@example.com`;
  const phone = `08${String(stamp).slice(-10)}`;

  await page.goto("/customers");
  await page.getByRole("button", { name: "Add Customer" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Full name").fill("Eka Pratama");
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByLabel("Phone").fill(phone);
  await dialog.getByRole("button", { name: "Add customer" }).click();
  await expect(page.getByText("Customer created")).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();

  // Email duplikat -> ditolak server, modal tetap terbuka.
  await page.getByRole("button", { name: "Add Customer" }).first().click();
  await dialog.getByLabel("Full name").fill("Eka Duplikat");
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByLabel("Phone").fill(`09${String(stamp).slice(-10)}`);
  await dialog.getByRole("button", { name: "Add customer" }).click();
  await expect(dialog).toBeVisible();
  await expect(page.getByText("Customer created")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // Ubah lewat halaman detail.
  await page.getByText(email).click();
  await expect(page.getByRole("heading", { name: "Eka Pratama" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Send email" })).toHaveAttribute(
    "href",
    `mailto:${email}`,
  );
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog.getByLabel("Full name").fill("Eka Pratama Putra");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Customer updated")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Eka Pratama Putra" })).toBeVisible();
  await expect(page.getByText("No orders yet")).toBeVisible();
  await expect(page.getByText("Completed Orders", { exact: true })).toBeVisible();
  await expect(page.getByText("From completed orders")).toBeVisible();

  // Export CSV.
  await page.goto("/customers");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.csv$/);
});
