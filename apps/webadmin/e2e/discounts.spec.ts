import { expect, type Page, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

async function fillForm(page: Page, code: string) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Discount code").fill(code);
  await dialog.getByLabel("Value (%)").fill("15");
  await dialog.getByLabel("Start date").fill("01 Jan 2030");
  await dialog.getByLabel("End date").fill("31 Jan 2030");
  await dialog.getByLabel("Usage limit").fill("50");
  return dialog;
}

test("discounts: buat diskon persen, kode duplikat ditolak, nonaktifkan", async ({ page }) => {
  await loginAsOwner(page);
  const code = `E2E${Date.now().toString().slice(-8)}`;

  await page.goto("/discounts");
  await page.getByRole("button", { name: "Add Discount" }).first().click();
  const dialog = await fillForm(page, code);
  await dialog.getByRole("button", { name: "Create discount" }).click();
  await expect(page.getByText("Discount created")).toBeVisible();
  const row = page.getByRole("row", { name: new RegExp(code) });
  await expect(row).toBeVisible();
  await expect(row.getByText("15% off")).toBeVisible();
  // Mulai 2030, jadi status turunan = scheduled.
  await expect(row.getByText(/scheduled/i)).toBeVisible();

  // Kode duplikat ditolak.
  await page.getByRole("button", { name: "Add Discount" }).first().click();
  await fillForm(page, code);
  await dialog.getByRole("button", { name: "Create discount" }).click();
  await expect(dialog).toBeVisible();
  await expect(page.getByText("Discount created")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel" }).click();

  // Nonaktifkan lewat modal edit.
  await row.click();
  await expect(dialog.getByLabel("Discount code")).toHaveValue(code);
  await dialog.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "Inactive" }).click();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Discount updated")).toBeVisible();
  await expect(row.getByText(/inactive/i)).toBeVisible();
});

test("discounts: sasaran VIP dan newsletter menampilkan syaratnya", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/discounts");
  await page.getByRole("button", { name: "Add Discount" }).first().click();
  const dialog = page.getByRole("dialog");
  const vip = dialog.getByText(
    "Customers with a lifetime value of at least Rp 100.000.000. Online buyers must be signed in.",
  );
  const newsletter = dialog.getByText("Buyers whose email is subscribed to the newsletter.");
  await expect(vip).toHaveCount(0);

  await dialog.getByRole("combobox", { name: "Applies to" }).click();
  await page.getByRole("option", { name: "VIP customers" }).click();
  await expect(vip).toBeVisible();

  await dialog.getByRole("combobox", { name: "Applies to" }).click();
  await page.getByRole("option", { name: "Newsletter subscribers" }).click();
  await expect(newsletter).toBeVisible();
  await expect(vip).toHaveCount(0);
});
