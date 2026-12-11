import { stabilize, useClientScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

// Tombol "Sold Out" nonaktif tampil beda dari tombol "Join the Waitlist" website lama (K33),
// jadi dua keadaan habis ini dibanding ke screenshot app baru.

test("pdp sold-out variant selected", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-pdp-sale");
  await page.goto(app.webclient("/product/SOFA-001"));
  // Klik sebelum hydrate hilang begitu saja, jadi diulang sampai varian benar-benar terpilih.
  const white = page.getByRole("button", { name: /white/i }).first();
  await expect(async () => {
    await white.click();
    await expect(white).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
  await stabilize(page);
  await expect(page).toHaveScreenshot("pdp-variant-soldout.png", { fullPage: true });
});

test("pdp all variants sold out", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-pdp-soldout");
  await page.goto(app.webclient("/product/SOFA-001"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("pdp-soldout.png", { fullPage: true });
});
