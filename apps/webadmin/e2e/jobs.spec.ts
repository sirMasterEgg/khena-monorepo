import { expect, test } from "@playwright/test";
import { adminPost } from "./helpers/api";
import { choose, loginAsOwner } from "./helpers/auth";

test("jobs: buat lowongan dengan slug otomatis, lalu hapus", async ({ page }) => {
  await loginAsOwner(page);
  // Department dan employment type tidak di-seed; diisi lewat API admin (CRUD baru).
  const stamp = Date.now();
  const dept = await adminPost(page, "/admin/departments", { name: `Design ${stamp}` });
  expect(dept.status).toBe(201);
  const type = await adminPost(page, "/admin/employment-types", { name: `Full-time ${stamp}` });
  expect(type.status).toBe(201);

  const title = `Desainer ${stamp}`;
  await page.goto("/jobs/new");
  await page.getByLabel("Position title").fill(title);
  await choose(page, "Department", `Design ${stamp}`);
  await choose(page, "Employment type", `Full-time ${stamp}`);
  await page.getByLabel("Location").fill("Bandung");
  await page.getByLabel("Role description").fill("Mendesain furnitur.");
  await page.getByLabel("Requirements").fill("Pengalaman 3 tahun.");
  await page.getByRole("button", { name: /Save|Create/ }).click();
  await expect(page.getByText("Position created")).toBeVisible();

  await expect(page.getByRole("row", { name: new RegExp(title) })).toHaveCount(1);
  await page
    .getByRole("row", { name: new RegExp(title) })
    .getByRole("button")
    .click();
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText(title)).toHaveCount(0);
});
