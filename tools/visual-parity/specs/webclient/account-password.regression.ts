import type { Page } from "@playwright/test";
import type { AppUrls } from "../../helpers/apps";
import { stabilize, useClientScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

const SECTION = '[data-testid="account-change-password"]';

async function openAccount(page: Page, app: AppUrls) {
  await useClientScenario(page, app, "wc-account-user");
  await page.goto(app.webclient("/account"));
  await expect(page.getByRole("heading", { level: 1, name: "Dewi Lestari" })).toBeVisible();
  await stabilize(page);
  // stabilize menyembunyikan section ini (NEW_ONLY_SELECTORS, K48). Selector dengan spesifisitas sama
  // yang ditulis belakangan menang, jadi di sini section ditampilkan lagi.
  await page.addStyleTag({ content: `${SECTION}{display:block!important}` });
  await expect(page.locator(SECTION)).toBeVisible();
}

test("account page change password section", async ({ page, app }) => {
  await openAccount(page, app);
  await expect(page).toHaveScreenshot("account-change-password.png", { fullPage: true });
});

test("account page change password validation", async ({ page, app }) => {
  await openAccount(page, app);
  await page.getByRole("button", { name: "Update Password" }).click();
  await expect(page.getByText("Enter your current password")).toBeVisible();
  await expect(page.getByText(/contain a letter and a number/)).toBeVisible();
  await expect(page.getByText("Confirm your new password")).toBeVisible();
  // Fokus ke field pertama yang salah menggulir halaman; tanpa kembali ke atas, header sticky ikut
  // terfoto di tengah halaman.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page).toHaveScreenshot("account-change-password-validation.png", { fullPage: true });
});
