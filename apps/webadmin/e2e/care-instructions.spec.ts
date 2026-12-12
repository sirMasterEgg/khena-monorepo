import { expect, type Page, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

/** Dipakai semua produk seed, jadi tidak boleh bisa dihapus. */
const SEEDED = "Wipe clean with a soft, damp cloth.";

async function add(page: Page, text: string) {
  await page.getByRole("button", { name: "Add Instruction" }).click();
  await page.getByRole("dialog").getByLabel("Instruction").fill(text);
  await page.getByRole("button", { name: "Create instruction" }).click();
}

async function chooseAction(page: Page, text: string, action: "Edit" | "Delete") {
  await page.getByRole("button", { name: `Actions for ${text}` }).click();
  await page.getByRole("menuitem", { name: action }).click();
}

async function remove(page: Page, text: string) {
  await chooseAction(page, text, "Delete");
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
}

test("care instructions: tambah, duplikat ditolak, ubah, hapus", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/care-instructions");
  await expect(page.getByRole("cell", { name: SEEDED, exact: true })).toBeVisible();

  const text = `E2E care ${Date.now()}`;
  await add(page, text);
  await expect(page.getByText("Instruction created")).toBeVisible();
  await expect(page.getByRole("cell", { name: text, exact: true })).toBeVisible();

  // Duplikat (beda huruf besar) ditolak dan pesannya tampil di field.
  await add(page, text.toUpperCase());
  await expect(
    page.getByRole("dialog").getByText("This care instruction already exists."),
  ).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const renamed = `${text} baru`;
  await chooseAction(page, text, "Edit");
  await page.getByRole("dialog").getByLabel("Instruction").fill(renamed);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Instruction updated")).toBeVisible();
  await expect(page.getByRole("cell", { name: renamed, exact: true })).toBeVisible();

  await remove(page, SEEDED);
  await expect(page.getByText("This care instruction is still used by products.")).toBeVisible();
  await expect(page.getByRole("cell", { name: SEEDED, exact: true })).toBeVisible();

  await remove(page, renamed);
  await expect(page.getByText("Instruction deleted")).toBeVisible();
  await expect(page.getByRole("cell", { name: renamed, exact: true })).toHaveCount(0);
});
