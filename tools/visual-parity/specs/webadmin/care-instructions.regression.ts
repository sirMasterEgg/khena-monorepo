// Menu Care Instructions (K49): tidak ada di backpanel lama, jadi dibanding ke app baru.
import type { Page } from "@playwright/test";
import type { AppUrls } from "../../helpers/apps";
import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

async function open(page: Page, app: AppUrls, scenario: string, ready: string) {
  await useScenario(page, app, scenario);
  await page.goto(app.webadmin("/care-instructions"));
  await page.getByText(ready).waitFor();
}

test("care instructions list", async ({ page, app }) => {
  await open(page, app, "care-instructions-full", "Avoid direct sunlight.");
  await stabilize(page);
  await expect(page).toHaveScreenshot("list.png", { fullPage: true });
});

test("care instructions empty", async ({ page, app }) => {
  await open(page, app, "care-instructions-empty", "No care instructions yet");
  await stabilize(page);
  await expect(page).toHaveScreenshot("empty.png", { fullPage: true });
});

test("care instructions edit modal", async ({ page, app }) => {
  await open(page, app, "care-instructions-full", "Avoid direct sunlight.");
  await page.getByRole("button", { name: "Actions for Avoid direct sunlight." }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await page.getByRole("dialog").getByText("Edit instruction").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("edit-modal.png", { fullPage: true });
});
