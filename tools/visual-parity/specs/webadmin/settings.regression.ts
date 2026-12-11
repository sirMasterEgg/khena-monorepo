// Halaman Settings baru (K36): tidak ada padanannya di backpanel lama, jadi dibanding ke app baru.
import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("settings general tab", async ({ page, app }) => {
  await useScenario(page, app, "users-roles");
  await page.goto(app.webadmin("/settings/general"));
  await page.getByText("Coming soon").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("general-tab.png", { fullPage: true });
});

test("settings users tab", async ({ page, app }) => {
  await useScenario(page, app, "users-roles");
  await page.goto(app.webadmin("/settings/users"));
  await page.getByText("rina@khena.com").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("users-tab.png", { fullPage: true });
});

test("settings roles tab", async ({ page, app }) => {
  await useScenario(page, app, "users-roles");
  await page.goto(app.webadmin("/settings/roles"));
  await page.getByText("Warehouse Staff").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("roles-tab.png", { fullPage: true });
});

test("settings role form modal", async ({ page, app }) => {
  await useScenario(page, app, "users-roles");
  await page.goto(app.webadmin("/settings/roles"));
  await page.getByText("Warehouse Staff").first().waitFor();
  await page.getByRole("button", { name: "Add Role" }).click();
  await page.getByRole("dialog").getByText("Permissions").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("role-form.png", { fullPage: true });
});

test("settings user form modal", async ({ page, app }) => {
  await useScenario(page, app, "users-roles");
  await page.goto(app.webadmin("/settings/users"));
  await page.getByText("rina@khena.com").first().waitFor();
  await page.getByRole("button", { name: "Add User" }).click();
  await page.getByRole("dialog").getByText("New User").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("user-form.png", { fullPage: true });
});
