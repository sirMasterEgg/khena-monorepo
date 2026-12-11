// Lonceng notifikasi (K38): backpanel lama hanya punya ikon tanpa fungsi, jadi dibanding ke app baru.
import type { Page } from "@playwright/test";
import type { AppUrls } from "../../helpers/apps";
import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

async function openPendingTasks(page: Page, app: AppUrls, scenario: string) {
  await useScenario(page, app, scenario);
  await page.goto(app.webadmin("/pending-tasks"));
  await page.getByRole("heading", { name: "Pending Tasks" }).waitFor();
}

test("notification bell with unread badge and popover", async ({ page, app }) => {
  await openPendingTasks(page, app, "notifications-unread");
  await page.getByTestId("notification-badge").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("bell-unread.png", { fullPage: true });

  await page.getByRole("button", { name: "Notifications" }).click();
  await page.getByRole("dialog").getByText("sari@example.com").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("popover-list.png", { fullPage: true });
});

test("notification popover empty", async ({ page, app }) => {
  await openPendingTasks(page, app, "dashboard-empty");
  await page.getByRole("button", { name: "Notifications" }).click();
  await page.getByRole("dialog").getByText("No notifications yet").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("popover-empty.png", { fullPage: true });
});
