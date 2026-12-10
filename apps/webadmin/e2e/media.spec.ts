import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

const CHAIR = `${import.meta.dirname}/fixtures/chair.png`;
const FAKE_IMAGE = `${import.meta.dirname}/fixtures/fake-image.png`;

test("buat folder, rename, lalu hapus", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/media");
  const name = `E2E Folder ${Date.now()}`;

  await page.getByRole("button", { name: "New folder" }).click();
  await page.getByLabel("Folder name").fill(name);
  await page.getByRole("button", { name: "Create folder" }).click();
  await expect(page.getByText("Folder dibuat")).toBeVisible();
  await expect(page.getByTestId("folder-card").filter({ hasText: name })).toBeVisible();

  await page.getByLabel(`Folder menu ${name}`).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByLabel("Folder name").fill(`${name} Baru`);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Folder di-rename")).toBeVisible();
  await expect(page.getByTestId("folder-card").filter({ hasText: `${name} Baru` })).toBeVisible();

  await page.getByLabel(`Folder menu ${name} Baru`).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Folder dihapus")).toBeVisible();
  await expect(page.getByTestId("folder-card").filter({ hasText: name })).toHaveCount(0);
});

// Butuh object storage (MinIO via docker-compose) karena file benar-benar disimpan ke S3.
test("upload PNG lalu hapus file", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/media");

  await page.locator('input[type="file"]').setInputFiles(CHAIR);
  await expect(page.getByText("1 file diunggah")).toBeVisible();
  await expect(page.getByText("chair.png").first()).toBeVisible();

  await page.getByLabel("File menu chair.png").first().click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("File dihapus")).toBeVisible();
});

test("upload file teks bernama .png ditolak", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/media");

  await page.locator('input[type="file"]').setInputFiles(FAKE_IMAGE);
  await expect(page.getByText("Format file harus JPG, PNG, atau WebP.")).toBeVisible();
});
