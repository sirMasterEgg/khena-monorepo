import { stabilize, useClientScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("pdp with discount and low stock", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-pdp-sale");
  await page.goto(app.webclient("/product/SOFA-001"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("pdp-sale.png", { fullPage: true });
});

test("pdp without images", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-pdp-noimage");
  await page.goto(app.webclient("/product/SOFA-001"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("pdp-noimage.png", { fullPage: true });
});

test("pdp not found", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-pdp-notfound");
  await page.goto(app.webclient("/product/TIDAK-ADA"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("pdp-notfound.png", { fullPage: true });
});
