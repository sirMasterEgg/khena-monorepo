import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("sign in", async ({ page, app }) => {
  await useScenario(page, app, "sign-in");
  await page.goto(app.webadmin("/sign-in"));
  await page.getByRole("button", { name: "Sign in" }).waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("sign-in.png", { fullPage: true });
});

test("sign in error", async ({ page, app }) => {
  await useScenario(page, app, "sign-in");
  await page.goto(app.webadmin("/sign-in"));
  await page.getByLabel("Email Address").fill("admin@khena.com");
  await page.getByLabel("Password", { exact: true }).fill("salah-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("invalid credentials").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("sign-in-error.png", { fullPage: true });
});
