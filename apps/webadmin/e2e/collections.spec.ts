import { expect, type Page, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

const CHAIR = `${import.meta.dirname}/fixtures/chair.png`;

/** Unggah gambar uji ke Media Library (butuh object storage: MinIO via docker-compose). */
async function uploadChair(page: Page) {
  await page.goto("/media");
  await page.locator('input[type="file"]').setInputFiles(CHAIR);
  await expect(page.getByText("1 file uploaded")).toBeVisible();
}

/** Cari produk, klik hasilnya, lalu pilih varian — alur dua tingkat seperti backpanel lama. */
async function addVariant(page: Page, search: string, productLabel: string, variantLabel: string) {
  await page.getByPlaceholder("Search products...").fill(search);
  await page.getByRole("button", { name: productLabel }).click();
  await page.getByRole("button", { name: variantLabel }).click();
}

async function chooseImage(page: Page, index: number) {
  await page.getByRole("button", { name: "Choose image" }).nth(index).click();
  await page.getByRole("dialog").getByTitle("chair.png").first().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("collection: buat dengan 2 varian dan cover, ubah urutan, lalu hapus", async ({ page }) => {
  await loginAsOwner(page);
  await uploadChair(page);

  const tag = Date.now();
  const name = `E2E Collection ${tag}`;

  await page.goto("/collections/new");
  await page.getByPlaceholder("Collection name").fill(name);
  await page.getByPlaceholder("collection-slug").fill(`e2e-collection-${tag}`);
  await addVariant(page, "Sofa Alpha", "Sofa Alpha (SOFA-001)", "Sofa Alpha — SOFA-001-BLK");
  await addVariant(page, "Meja Beta", "Meja Beta (MEJA-001)", "Meja Beta — MEJA-001-OAK");
  await chooseImage(page, 0);
  await chooseImage(page, 1);

  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Collection created")).toBeVisible();
  await expect(page).toHaveURL(/\/collections$/);

  // Ubah urutan: Meja Beta naik ke posisi pertama, lalu simpan.
  await page.getByPlaceholder("Search collections...").fill(name);
  await page.getByText(name).click();
  await expect(page.getByText("Sofa Alpha — SOFA-001-BLK")).toBeVisible();
  await page.getByRole("button", { name: "Move up" }).nth(1).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Collection updated")).toBeVisible();

  // Urutan baru bertahan setelah dimuat ulang dari server.
  await page.getByPlaceholder("Search collections...").fill(name);
  await page.getByText(name).click();
  await expect(page.getByText("Meja Beta — MEJA-001-OAK")).toBeVisible();
  const rows = page.getByText(/ — (SOFA|MEJA)-001-/);
  await expect(rows.first()).toHaveText("Meja Beta — MEJA-001-OAK");
  await page.getByRole("button", { name: "Cancel" }).click();

  // Hapus lewat menu baris + konfirmasi modal.
  await page.getByPlaceholder("Search collections...").fill(name);
  const row = page.getByRole("row", { name: new RegExp(name) });
  await row.getByRole("button").last().click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Collection deleted")).toBeVisible();
  await expect(page.getByText(name)).toHaveCount(0);
});

test("collection: simpan form kosong menampilkan error validasi per field", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/collections/new");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Collection name is required")).toBeVisible();
  await expect(page.getByText("Cover image is required")).toBeVisible();
  await expect(page.getByText("Hero image is required")).toBeVisible();
});

test("collection: simpan tanpa hero image menampilkan notifikasi dan menggulir ke kartunya", async ({
  page,
}) => {
  await loginAsOwner(page);
  await uploadChair(page);
  await page.goto("/collections/new");
  const tag = Date.now();
  await page.getByPlaceholder("Collection name").fill(`E2E Tanpa Hero ${tag}`);
  await page.getByPlaceholder("collection-slug").fill(`e2e-tanpa-hero-${tag}`);
  await chooseImage(page, 0);
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByText("Please fix the highlighted fields.")).toBeVisible();
  await expect(page.getByText("Hero image is required")).toBeInViewport();
});
