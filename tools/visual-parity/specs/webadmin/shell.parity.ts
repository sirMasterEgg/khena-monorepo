import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("shell sidebar open and closed", async ({ page, app }) => {
  await useScenario(page, app, "shell");
  await page.goto(app.webadmin("/settings/general"));
  await page.getByRole("button", { name: "Toggle sidebar" }).first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("shell-open.png", { fullPage: true });

  await page.getByRole("button", { name: "Toggle sidebar" }).locator("visible=true").click();
  await stabilize(page);
  await expect(page).toHaveScreenshot("shell-closed.png", { fullPage: true });
});
