import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

// Tab Catalogue (K34) hanya ada di webadmin baru. `stabilize` menyembunyikan tombol tabnya
// (NEW_ONLY_SELECTORS) supaya spec banding halaman Pages tetap sama dengan backpanel lama;
// yang dibandingkan di sini adalah isi tab.

test("pages catalogue empty", async ({ page, app }) => {
  await useScenario(page, app, "pages-catalogue-empty");
  await page.goto(app.webadmin("/pages/catalogue"));
  await page.getByText("No catalogue uploaded yet").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("pages-catalogue-empty.png", { fullPage: true });
});

test("pages catalogue filled", async ({ page, app }) => {
  await useScenario(page, app, "pages-catalogue-full");
  await page.goto(app.webadmin("/pages/catalogue"));
  await page.getByText("12.4 MB · 84 pages").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("pages-catalogue-full.png", { fullPage: true });
});
