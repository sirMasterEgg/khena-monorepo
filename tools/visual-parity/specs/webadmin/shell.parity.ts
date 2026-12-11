import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("shell sidebar open and closed", async ({ page, app }) => {
  // Halaman Settings baru berbeda dari yang lama (K36), jadi shell diuji di Pending Tasks.
  await useScenario(page, app, "dashboard-empty");
  await page.goto(app.webadmin("/pending-tasks"));
  await page.getByRole("button", { name: "Toggle sidebar" }).first().waitFor();
  await page.getByRole("heading", { name: "Pending Tasks" }).waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("shell-open.png", { fullPage: true });

  await page.getByRole("button", { name: "Toggle sidebar" }).locator("visible=true").click();
  await stabilize(page);
  await expect(page).toHaveScreenshot("shell-closed.png", { fullPage: true });
});
