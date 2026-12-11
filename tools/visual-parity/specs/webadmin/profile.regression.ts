// Halaman Profile (K37): tidak ada di backpanel lama, jadi dibanding ke app baru.
import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("profile page", async ({ page, app }) => {
  await useScenario(page, app, "shell");
  await page.goto(app.webadmin("/profile"));
  await page.getByRole("heading", { name: "Account details" }).waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("profile.png", { fullPage: true });
});
