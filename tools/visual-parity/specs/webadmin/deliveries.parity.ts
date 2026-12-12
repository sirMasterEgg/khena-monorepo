import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("deliveries empty", async ({ page, app }) => {
  await useScenario(page, app, "deliveries-empty");
  await page.goto(app.webadmin("/deliveries"));
  await page.getByText("Deliveries").first().waitFor();
  await page.waitForLoadState("networkidle");
  await stabilize(page);
  await expect(page).toHaveScreenshot("deliveries-empty.png", { fullPage: true });
});
