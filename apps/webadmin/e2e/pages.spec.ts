import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;
const CATALOGUE_PDF = `${import.meta.dirname}/fixtures/catalogue-3-pages.pdf`;
const CHAIR = `${import.meta.dirname}/fixtures/chair.png`;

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

// Butuh object storage (MinIO), sama seperti spec Media Library.
test("pages: upload katalog PDF menampilkan sampul; terbit hanya lewat Publish", async ({
  page,
  request,
}) => {
  test.slow();
  const publicCatalogue = async () =>
    (await (await request.get(`${API}/pages?page=catalogue&section=file`)).json()).data;
  await loginAsOwner(page);
  await page.goto("/pages/catalogue");
  await page.getByLabel("Edition").fill("2026 Edition");
  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles(CATALOGUE_PDF);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Section updated")).toBeVisible();
  await expect(page.getByText(/\b3 pages\b/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Open" })).toHaveAttribute("href", /\.pdf$/);
  // Sampul digambar browser dari halaman pertama PDF.
  await expect(page.getByRole("img", { name: "Catalogue cover" })).toHaveAttribute("src", /\.jpg$/);

  // Upload pertama belum terbit.
  await expect(page.getByText("Draft", { exact: true })).toBeVisible();
  expect(await publicCatalogue()).toEqual([]);
  // Toast muncul tepat di bawah mouse (bekas klik Save) dan menutupi tombol; selama di-hover ia tidak
  // tertutup sendiri, jadi mouse disingkirkan dulu.
  await page.mouse.move(0, 0);
  await expect(page.getByText("Section updated")).toBeHidden({ timeout: 10_000 });
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Catalogue published")).toBeVisible();
  const [published] = await publicCatalogue();
  expect(published.data.thumbnailUrl).toMatch(/\/pages\/catalogue\/file\/.+\.jpg$/);

  await page.mouse.move(0, 0);
  await expect(page.getByText("Catalogue published")).toBeHidden({ timeout: 10_000 });
  await page.getByRole("button", { name: "Unpublish" }).click();
  await expect(page.getByText("Catalogue unpublished")).toBeVisible();
  expect(await publicCatalogue()).toEqual([]);
  await page.mouse.move(0, 0);
  await expect(page.getByText("Catalogue unpublished")).toBeHidden({ timeout: 10_000 });

  // Tipe dideteksi dari isi file, bukan dari nama atau klaim browser.
  await fileInput.setInputFiles({
    name: "bukan.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("ini teks biasa"),
  });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("File must be a PDF.")).toBeVisible();
  await expect(page.getByText(/\b3 pages\b/)).toBeVisible();
});

// Butuh object storage (MinIO): hero seed belum bergambar, sedangkan editor mewajibkan gambar.
test("pages: alt text Main Hero tersimpan", async ({ page, request }) => {
  await loginAsOwner(page);
  await page.goto("/pages/landing/mainHero");
  const alt = `Ruang keluarga ${Date.now()}`;

  await page.locator('input[type="file"]').setInputFiles(CHAIR);
  await page.getByLabel("Image alt text").fill(alt);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Section updated")).toBeVisible();

  await page.goto("/pages/landing/mainHero");
  await expect(page.getByLabel("Image alt text")).toHaveValue(alt);

  const published = await (await request.get(`${API}/pages?page=home&section=mainHero`)).json();
  expect(published.data[0].data.image).toEqual({
    url: expect.stringMatching(/\/pages\/home\/mainHero\/.+\.png$/),
    alt,
  });
});

// Butuh object storage (MinIO). Gambar di atas 5 MB diunggah bertahap sebelum section disimpan.
test("pages: gambar hero 11 MB tersimpan, file palsu ditolak saat dipilih", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/pages/landing/bottomHero");
  const input = page.locator('input[type="file"]');

  await input.setInputFiles({
    name: "palsu.png",
    mimeType: "image/png",
    buffer: Buffer.from("MZ bukan gambar"),
  });
  await expect(page.getByText("File must be JPG, PNG, or WebP.")).toBeVisible();

  const png = Buffer.concat([await readFile(CHAIR), Buffer.alloc(11 * 1024 * 1024)]);
  await input.setInputFiles({ name: "besar.png", mimeType: "image/png", buffer: png });
  await page.getByLabel("Image alt text").fill("Gambar besar");
  const saved = page.waitForResponse(
    (r) =>
      /\/admin\/pages(\/[0-9a-f-]+)?$/.test(r.url()) &&
      r.request().method() !== "GET" &&
      r.request().method() !== "OPTIONS",
  );
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Section updated")).toBeVisible();
  const { url } = (await (await saved).json()).data.data.image;
  expect((await (await page.request.get(url)).body()).equals(png)).toBe(true);
});
