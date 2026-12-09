import { expect, test } from "@playwright/test";

test("halaman awal menampilkan judul Khena", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Khena" })).toBeVisible();
});
