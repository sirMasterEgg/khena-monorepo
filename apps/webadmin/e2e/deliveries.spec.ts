import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

test("deliveries: papan minggu tampil dan navigasi minggu mengubah URL", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/deliveries");
  await expect(page.getByRole("heading", { name: "Deliveries" })).toBeVisible();
  // Tujuh kolom hari (Senin-Minggu) selalu dirender, walau kosong.
  await expect(page.getByText(/^Mon \d+/).first()).toBeVisible();
  await expect(page.getByText(/^Sun \d+/).first()).toBeVisible();

  await page.getByRole("button", { name: "Minggu berikutnya" }).click();
  await expect(page).toHaveURL(/week=/);
  await expect(page.getByText(/^Mon \d+/).first()).toBeVisible();
});
