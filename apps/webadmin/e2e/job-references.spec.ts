import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

test("departments: tambah, ubah, hapus lewat UI", async ({ page }) => {
  const stamp = Date.now();
  await loginAsOwner(page);
  await page.goto("/jobs");
  await page.getByTestId("job-references-link").click();
  await expect(page).toHaveURL(/\/jobs\/references$/);

  await page.getByRole("button", { name: "Add Department" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill(`Design ${stamp}`);
  await page.getByRole("button", { name: "Create department" }).click();
  await expect(page.getByText("Department created")).toBeVisible();
  const row = page.getByRole("row", { name: new RegExp(`Design ${stamp}`) });
  await expect(row).toBeVisible();

  await row.getByRole("button").click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill(`Studio ${stamp}`);
  await page.getByRole("button", { name: "Save changes" }).click();
  const renamed = page.getByRole("row", { name: new RegExp(`Studio ${stamp}`) });
  await expect(renamed).toBeVisible();

  await renamed.getByRole("button").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(renamed).toHaveCount(0);
});

test("employment types: tambah dan hapus lewat UI", async ({ page }) => {
  const stamp = Date.now();
  await loginAsOwner(page);
  await page.goto("/jobs/references/employment-types");

  await page.getByRole("button", { name: "Add Employment type" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill(`Contract ${stamp}`);
  await page.getByRole("button", { name: "Create employment type" }).click();
  await expect(page.getByText("Employment type created")).toBeVisible();
  const row = page.getByRole("row", { name: new RegExp(`Contract ${stamp}`) });
  await expect(row).toBeVisible();

  await row.getByRole("button").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(row).toHaveCount(0);
});
