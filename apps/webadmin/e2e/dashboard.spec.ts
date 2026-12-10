import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

test("owner melihat dashboard dan bisa mengganti periode", async ({ page }) => {
  await loginAsOwner(page);
  await expect(page.getByText("Sales Overview")).toBeVisible();
  await expect(page.getByText("Recent Orders")).toBeVisible();

  const dashboardCalls: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("/admin/dashboard") && !req.url().includes("/pending")) {
      dashboardCalls.push(req.url());
    }
  });
  await page.locator(".mantine-DatePickerInput-input").click();
  await page.getByRole("button", { name: "This year" }).click();
  await expect.poll(() => dashboardCalls.length).toBeGreaterThan(0);
  expect(dashboardCalls.at(-1)).toContain("start_date=");
  expect(dashboardCalls.at(-1)).toContain("end_date=");
});

test("halaman pending tasks terbuka dari URL", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/pending-tasks");
  await expect(page.getByRole("heading", { name: /pending/i }).first()).toBeVisible();
});
