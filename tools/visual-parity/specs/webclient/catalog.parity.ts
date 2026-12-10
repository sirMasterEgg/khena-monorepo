import { stabilize, useClientScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("landing with CMS content", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-landing");
  await page.goto(app.webclient("/"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("landing-cms.png", { fullPage: true });
});

test("landing fallback when CMS is empty", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-landing-fallback");
  await page.goto(app.webclient("/"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("landing-fallback.png", { fullPage: true });
});

test("shop all pieces", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shop");
  await page.goto(app.webclient("/shop"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("shop.png", { fullPage: true });
});

test("shop category filter active", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shop");
  await page.goto(app.webclient("/shop?category=sofa"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("shop-category.png", { fullPage: true });
});

test("shop filter without results", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shop");
  await page.goto(app.webclient("/shop?category=lounge-chair"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("shop-empty.png", { fullPage: true });
});

test("shop collection hero", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shop");
  await page.goto(app.webclient("/shop?collection=signature"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("shop-collection.png", { fullPage: true });
});

test("shop page 2", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shop");
  await page.goto(app.webclient("/shop?page=2"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("shop-page-2.png", { fullPage: true });
});

test("categories", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-categories");
  await page.goto(app.webclient("/categories"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("categories.png", { fullPage: true });
});

test("collections", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shop");
  await page.goto(app.webclient("/collections"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("collections.png", { fullPage: true });
});

test("search drawer with results", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shop");
  await page.goto(app.webclient("/about"));
  await stabilize(page);
  await page.getByRole("button", { name: "Search" }).click();
  await page
    .getByRole("searchbox")
    .or(page.getByPlaceholder(/search/i))
    .first()
    .fill("sofa");
  await page.waitForTimeout(1200);
  await expect(page).toHaveScreenshot("search-results.png");
});
