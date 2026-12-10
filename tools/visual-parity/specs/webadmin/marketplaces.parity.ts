import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("marketplaces overview", async ({ page, app }) => {
  await useScenario(page, app, "marketplaces-full");
  await page.goto(app.webadmin("/marketplaces"));
  await page.getByText("TKP-1001").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("marketplaces-full.png", { fullPage: true });
});

test("marketplaces empty", async ({ page, app }) => {
  await useScenario(page, app, "marketplaces-empty");
  await page.goto(app.webadmin("/marketplaces"));
  await page.getByText("No marketplace orders yet").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("marketplaces-empty.png", { fullPage: true });
});

test("marketplaces log order modal", async ({ page, app }) => {
  await useScenario(page, app, "marketplaces-full");
  await page.goto(app.webadmin("/marketplaces"));
  await page.getByText("TKP-1001").first().waitFor();
  await page.getByRole("button", { name: "Log order" }).click();
  await page.getByRole("dialog").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("marketplaces-log-modal.png", { fullPage: true });
});

test("marketplaces import menu", async ({ page, app }) => {
  await useScenario(page, app, "marketplaces-full");
  await page.goto(app.webadmin("/marketplaces"));
  await page.getByText("TKP-1001").first().waitFor();
  await page.getByRole("button", { name: "Import" }).click();
  await page.getByRole("menuitem", { name: "Download template" }).waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("marketplaces-import-menu.png", { fullPage: true });
});
