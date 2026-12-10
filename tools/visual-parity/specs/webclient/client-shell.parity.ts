import { stabilize, useClientScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("shell about page", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shell");
  await page.goto(app.webclient("/about"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("about.png", { fullPage: true });
});

test("shell mega menu shop", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shell");
  await page.goto(app.webclient("/about"));
  await stabilize(page);
  await page.getByRole("link", { name: "SHOP" }).first().hover();
  await page.getByRole("link", { name: "Sofa" }).first().waitFor();
  await page.waitForTimeout(600);
  await expect(page).toHaveScreenshot("mega-menu-shop.png");
});

test("shell mobile menu", async ({ page, app }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await useClientScenario(page, app, "wc-shell");
  await page.goto(app.webclient("/about"));
  await stabilize(page);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.waitForTimeout(700);
  await expect(page).toHaveScreenshot("mobile-menu.png");
});

test("shell search drawer", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shell");
  await page.goto(app.webclient("/about"));
  await stabilize(page);
  await page.getByRole("button", { name: "Search" }).click();
  await page.waitForTimeout(700);
  await expect(page).toHaveScreenshot("search-drawer.png");
});
