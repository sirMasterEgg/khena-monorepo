import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("deliveries this week", async ({ page, app }) => {
  await useScenario(page, app, "deliveries-full");
  await page.goto(app.webadmin("/deliveries"));
  await page.getByText("SO-202611-0004").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("deliveries-week.png", { fullPage: true });
});

test("deliveries empty", async ({ page, app }) => {
  await useScenario(page, app, "deliveries-empty");
  await page.goto(app.webadmin("/deliveries"));
  await page.getByText("Deliveries").first().waitFor();
  await page.waitForLoadState("networkidle");
  await stabilize(page);
  await expect(page).toHaveScreenshot("deliveries-empty.png", { fullPage: true });
});
