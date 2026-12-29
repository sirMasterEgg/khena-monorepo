import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { publicForm } from "./helpers/api";
import { loginAsOwner } from "./helpers/auth";

const hasObjectStorage = process.env.E2E_OBJECT_STORAGE === "1";
const PDF = Buffer.from("%PDF-1.4\n% file uji e2e\n%%EOF\n");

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

test("applications: CV pelamar bisa diunduh admin", async ({ page, request }) => {
  test.skip(!hasObjectStorage, "butuh MinIO di :9010 (E2E_OBJECT_STORAGE=1)");
  const name = `Pelamar CV ${Date.now()}`;
  await publicForm(request, "/careers/apply", {
    name,
    email: "pelamar.cv@example.com",
    phone: "081234567890",
    cv: { name: "cv-e2e.pdf", mimeType: "application/pdf", buffer: PDF },
  });

  await loginAsOwner(page);
  await page.goto("/applications");
  const row = page.getByRole("row", { name: new RegExp(name) });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    row.getByRole("button", { name: "Download CV" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("cv-e2e.pdf");
  expect(await readFile(await download.path())).toEqual(PDF);
});
