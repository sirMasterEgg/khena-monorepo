import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { publicForm } from "./helpers/api";
import { loginAsOwner } from "./helpers/auth";

const hasObjectStorage = process.env.E2E_OBJECT_STORAGE === "1";
const PDF = Buffer.from("%PDF-1.4\n% file uji e2e\n%%EOF\n");

test("messages: tandai dibaca, bintang, balas, dan hapus", async ({ page, request }) => {
  const subject = `Pertanyaan ${Date.now()}`;
  await publicForm(request, "/inquiries", {
    name: "Pengirim E2E",
    email: "pengirim.e2e@example.com",
    phone: "081234567890",
    subject,
    message: "Is another size available?",
  });

  await loginAsOwner(page);
  await page.goto("/messages");
  await page.getByText(subject).first().click();
  await expect(page.getByRole("heading", { name: subject })).toBeVisible();

  // Membuka pesan menandainya terbaca, jadi hilang dari tab Unread.
  await expect(page.getByRole("tab", { name: /^Unread \(0\)/ })).toBeVisible();
  await page.getByRole("tab", { name: /^All/ }).click();

  await page.getByText(subject).first().click();
  await page.getByRole("button", { name: "Star message" }).first().click();
  await page.getByRole("button", { name: "Mark as replied" }).click();
  await expect(page.getByRole("button", { name: "Replied", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Delete message" }).first().click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText(subject)).toHaveCount(0);
});

test("messages: lampiran pesan bisa diunduh admin", async ({ page, request }) => {
  test.skip(!hasObjectStorage, "butuh MinIO di :9010 (E2E_OBJECT_STORAGE=1)");
  const subject = `Lampiran ${Date.now()}`;
  await publicForm(request, "/inquiries", {
    name: "Pengirim Lampiran",
    email: "pengirim.lampiran@example.com",
    phone: "081234567890",
    subject,
    message: "Attached is our floor plan.",
    attachment: { name: "denah-e2e.pdf", mimeType: "application/pdf", buffer: PDF },
  });

  await loginAsOwner(page);
  await page.goto("/messages");
  await page.getByText(subject).first().click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "denah-e2e.pdf" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("denah-e2e.pdf");
  expect(await readFile(await download.path())).toEqual(PDF);
});
