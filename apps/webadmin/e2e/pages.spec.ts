import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;

// Upload gambar hero (multipart `@file:`) butuh object storage (MinIO), yang tidak tersedia
// di lingkungan ini; jalur `data` multipart + terbit diuji lewat section FAQ yang tanpa gambar.
test("pages: tambah item FAQ, tersimpan terbit, dan tampil di API publik", async ({
  page,
  request,
}) => {
  await loginAsOwner(page);
  await page.goto("/pages/faq");
  const question = `Pertanyaan E2E ${Date.now()}`;

  await page.getByRole("button", { name: "Add item" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Question").fill(question);
  await dialog.getByLabel("Answer").fill("Jawaban dari e2e.");
  await dialog.getByLabel("Category").fill("Umum");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Section updated")).toBeVisible();
  await expect(page.getByText(question)).toBeVisible();

  const published = await (await request.get(`${API}/pages?page=faq`)).json();
  expect(published.data[0].data.items.map((i: { question: string }) => i.question)).toContain(
    question,
  );
});
