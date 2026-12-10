import type { Page } from "@playwright/test";
import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

/** Tombol menu (titik tiga) pada tile color: ancestor terdekat yang memuat tepat satu button. */
const tileMenu = (page: Page, name: string) =>
  page
    .getByText(name, { exact: true })
    .locator("xpath=ancestor::div[count(.//button)=1][1]")
    .getByRole("button");

test("color list", async ({ page, app }) => {
  await useScenario(page, app, "color-list");
  await page.goto(app.webadmin("/color"));
  await page.getByText("Terracotta", { exact: true }).waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("color-list.png", { fullPage: true });
});

test("color list with empty material types", async ({ page, app }) => {
  await useScenario(page, app, "color-empty");
  await page.goto(app.webadmin("/color"));
  await page.getByText("Matte (0)").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("color-empty.png", { fullPage: true });
});

test("color add modal", async ({ page, app }) => {
  await useScenario(page, app, "color-list");
  await page.goto(app.webadmin("/color"));
  await page.getByRole("button", { name: "Add Matte color" }).click();
  await page.getByRole("dialog").getByText("Add Matte color").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("color-add-modal.png", { fullPage: true });
});

test("color edit modal with swatch", async ({ page, app }) => {
  await useScenario(page, app, "color-list");
  await page.goto(app.webadmin("/color"));
  await page.getByText("Terracotta", { exact: true }).waitFor();
  await tileMenu(page, "Terracotta").click();
  await page.getByRole("menuitem", { name: "Edit color" }).click();
  await page.getByRole("dialog").getByRole("img", { name: "Swatch" }).waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("color-edit-modal.png", { fullPage: true });
});
