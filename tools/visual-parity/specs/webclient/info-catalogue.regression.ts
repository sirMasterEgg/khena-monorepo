import { stabilize, useClientScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

// Keadaan "katalog belum diupload" tidak ada di website lama (K34).
test("catalogue not available yet", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info-empty");
  await page.goto(app.webclient("/info/catalogue"));
  await expect(page.getByText("The catalogue is not available yet.")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("catalogue-unavailable.png", { fullPage: true });
});

// Sampul dari halaman pertama PDF (K58) tidak ada di website lama.
test("catalogue with cover", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info-cover");
  await page.goto(app.webclient("/info/catalogue"));
  await expect(page.getByRole("img", { name: /catalogue cover/ })).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("catalogue-cover.png", { fullPage: true });
});
