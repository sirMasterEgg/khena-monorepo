import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("dashboard full", async ({ page, app }) => {
  await useScenario(page, app, "dashboard-full");
  await page.goto(app.webadmin("/"));
  await page.getByText("INV-2026-0101").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("dashboard-full.png", { fullPage: true });
});

test("dashboard empty", async ({ page, app }) => {
  await useScenario(page, app, "dashboard-empty");
  await page.goto(app.webadmin("/"));
  await page.getByText("Sales Overview").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("dashboard-empty.png", { fullPage: true });
});

test("pending tasks", async ({ page, app }) => {
  await useScenario(page, app, "dashboard-full");
  await page.goto(app.webadmin("/pending-tasks"));
  await page.getByText("INV-2026-0100").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("pending-tasks.png", { fullPage: true });
});
