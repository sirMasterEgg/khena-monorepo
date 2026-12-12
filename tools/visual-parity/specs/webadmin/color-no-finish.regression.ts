// Grup "No material type" (K50): backpanel lama tidak menampilkan warna tanpa material type.
import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("color list with colors without material type", async ({ page, app }) => {
  await useScenario(page, app, "color-no-finish");
  await page.goto(app.webadmin("/color"));
  await page.getByText("No material type (2)").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("color-no-finish.png", { fullPage: true });
});
