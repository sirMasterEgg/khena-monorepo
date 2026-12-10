import { expect, test } from "@playwright/test";
import { publicForm } from "./helpers/api";
import { loginAsOwner } from "./helpers/auth";

test("applications: lamaran spontan tampil dan bisa dihapus", async ({ page, request }) => {
  const name = `Pelamar ${Date.now()}`;
  await publicForm(request, "/careers/apply", {
    name,
    email: "pelamar.e2e@example.com",
    phone: "081234567890",
    description: "Tertarik bergabung.",
  });

  await loginAsOwner(page);
  await page.goto("/applications");
  const row = page.getByRole("row", { name: new RegExp(name) });
  await expect(row).toContainText("Spontaneous");
  await expect(row).toContainText("No file");

  await row.getByRole("button").click();
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText(name)).toHaveCount(0);
});
