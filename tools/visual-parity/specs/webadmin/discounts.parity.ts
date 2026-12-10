import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("discounts list with all statuses", async ({ page, app }) => {
  await useScenario(page, app, "discounts-full");
  await page.goto(app.webadmin("/discounts"));
  await page.getByText("WELCOME10").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("discounts-list.png", { fullPage: true });
});

test("discounts empty", async ({ page, app }) => {
  await useScenario(page, app, "discounts-empty");
  await page.goto(app.webadmin("/discounts"));
  await page.getByText("No discounts yet").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("discounts-empty.png", { fullPage: true });
});

for (const [name, option] of [
  ["percentage", null],
  ["fixed", "Fixed amount off"],
  ["free-shipping", "Free shipping"],
] as const) {
  test(`discount create modal ${name}`, async ({ page, app }) => {
    await useScenario(page, app, "discounts-full");
    await page.goto(app.webadmin("/discounts"));
    await page.getByRole("button", { name: "Add Discount" }).first().click();
    await page.getByRole("dialog").getByLabel("Discount code").waitFor();
    if (option) {
      await page.getByRole("dialog").getByLabel("Type", { exact: true }).click();
      await page.getByRole("option", { name: option }).click();
    }
    await stabilize(page);
    await expect(page).toHaveScreenshot(`discount-create-${name}.png`, { fullPage: true });
  });
}

test("discount edit modal", async ({ page, app }) => {
  await useScenario(page, app, "discounts-full");
  await page.goto(app.webadmin("/discounts"));
  await page.getByText("WELCOME10").first().click();
  await page.getByRole("dialog").getByLabel("Discount code").waitFor();
  await page.waitForFunction(
    () =>
      (document.querySelector('[role="dialog"] input') as HTMLInputElement | null)?.value !== "",
  );
  await stabilize(page);
  await expect(page).toHaveScreenshot("discount-edit-modal.png", { fullPage: true });
});
