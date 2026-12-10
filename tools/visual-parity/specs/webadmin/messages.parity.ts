import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("messages list", async ({ page, app }) => {
  await useScenario(page, app, "messages-full");
  await page.goto(app.webadmin("/messages"));
  await page.getByText("Custom dining table").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("messages-list.png", { fullPage: true });
});

test("messages empty", async ({ page, app }) => {
  await useScenario(page, app, "messages-empty");
  await page.goto(app.webadmin("/messages"));
  await page.getByText("No messages yet").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("messages-empty.png", { fullPage: true });
});

test("message detail with attachment", async ({ page, app }) => {
  await useScenario(page, app, "messages-full");
  await page.goto(app.webadmin("/messages/inq-1"));
  await page.getByText("denah.pdf").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("messages-detail.png", { fullPage: true });
});
