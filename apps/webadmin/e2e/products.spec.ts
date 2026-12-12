import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { choose, loginAsOwner } from "./helpers/auth";

const CHAIR = `${import.meta.dirname}/fixtures/chair.png`;
// Data seed wajib (`apps/backend/scripts/seed.ts`).
const CARE_LABEL = "Wipe clean with a soft, damp cloth.";

/** Unggah gambar uji ke Media Library (butuh object storage: MinIO via docker-compose). */
async function uploadChair(page: Page) {
  await page.goto("/media");
  await page.locator('input[type="file"]').setInputFiles(CHAIR);
  await expect(page.getByText("1 file uploaded")).toBeVisible();
}

/** Buka picker lewat `trigger`, lalu pilih gambar pertama bernama chair.png. */
async function pickChair(page: Page, trigger: () => Promise<void>) {
  await trigger();
  await page.getByRole("dialog").getByTitle("chair.png").first().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

/** Isi satu varian di tab General; `index` = urutan varian (mulai 0). */
async function fillVariant(page: Page, base: string, index: number, suffix: string) {
  // Label opsi warna berbentuk "Warna - Finish", jadi dicocokkan per awalan.
  await page.getByRole("combobox", { name: "Color / Finish" }).nth(index).click();
  await page
    .getByRole("option", { name: new RegExp(`^${index === 0 ? "Hitam" : "Putih"} - `) })
    .click();
  // SKU produk dihitung sebagai field pertama, jadi SKU varian dimulai dari indeks 1.
  await page
    .getByLabel("SKU", { exact: true })
    .nth(index + 1)
    .fill(suffix);
  await page.getByLabel("Price", { exact: true }).nth(index).fill("1500000");
  await page.getByLabel("Cost", { exact: true }).nth(index).fill("1000000");
  await pickChair(page, () =>
    page.getByText("Select", { exact: true }).nth(index).click({ force: true }),
  );
  await expect(page.getByLabel("SKU", { exact: true }).nth(index + 1)).toHaveValue(suffix);
  void base;
}

test("produk: buat 2 varian dengan gambar dari media library, edit hapus satu varian, export CSV", async ({
  page,
}) => {
  await loginAsOwner(page);
  await uploadChair(page);

  const tag = Date.now();
  const name = `E2E Produk ${tag}`;
  const base = `E2E${tag}`;

  await page.goto("/products/new");
  await page.getByLabel("Product Name").fill(name);
  await page.getByLabel("SKU", { exact: true }).first().fill(base);
  await choose(page, "Category", "Kursi");
  await fillVariant(page, base, 0, "A");
  await page.getByRole("button", { name: "Add Variant" }).click();
  await fillVariant(page, base, 1, "B");

  await page.getByRole("tab", { name: "Materials & Care" }).click();
  await page.getByPlaceholder("Enter material information").fill("Kayu jati");
  await page.getByLabel(CARE_LABEL).check();

  await page.getByRole("tab", { name: "Dimension" }).click();
  await page.getByLabel("Width (cm)", { exact: true }).fill("100");
  await page.getByLabel("Depth (cm)", { exact: true }).fill("50");
  await page.getByLabel("Height (cm)", { exact: true }).fill("80");
  await page.getByLabel("Weight (kg)", { exact: true }).fill("5");
  await page.getByLabel("Box W (cm)").fill("110");
  await page.getByLabel("Box D (cm)").fill("60");
  await page.getByLabel("Box H (cm)").fill("90");
  await page.getByLabel("Box Weight (kg)").fill("6");
  await pickChair(page, () => page.getByText("Select dimension diagram").click({ force: true }));
  await pickChair(page, () => page.getByText("Select box diagram").click({ force: true }));

  await page.getByRole("tab", { name: "Media" }).click();
  await pickChair(page, () =>
    page.getByText("Click to select images from the media library").click(),
  );

  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Product created")).toBeVisible();
  await expect(page).toHaveURL(/\/products$/);

  // Edit: hapus varian B lalu simpan; daftar varian di detail tinggal satu.
  await page.getByPlaceholder("Search products...").fill(base);
  await page.getByText(name).click();
  await expect(page.getByLabel("Product Name")).toHaveValue(name);
  await page.getByRole("button", { name: "Remove Variant" }).last().click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Product updated")).toBeVisible();

  await page.getByPlaceholder("Search products...").fill(base);
  await page.getByText(name).click();
  await expect(page.getByRole("button", { name: "Remove Variant" })).toHaveCount(1, {
    timeout: 10_000,
  });

  // Export CSV terunduh dan memuat base SKU produk uji.
  await page.goto("/products");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("products.csv");
  const path = await download.path();
  expect(await readFile(path, "utf8")).toContain(base);
});

test("produk: base SKU yang sudah dipakai ditolak dan pesannya muncul di field SKU", async ({
  page,
}) => {
  await loginAsOwner(page);
  await uploadChair(page);

  await page.goto("/products/new");
  await page.getByLabel("Product Name").fill(`E2E Duplikat ${Date.now()}`);
  // SOFA-001 sudah ada di data seed.
  await page.getByLabel("SKU", { exact: true }).first().fill("SOFA-001");
  await choose(page, "Category", "Sofa");
  await fillVariant(page, "SOFA-001", 0, "DUP");

  await page.getByRole("tab", { name: "Materials & Care" }).click();
  await page.getByPlaceholder("Enter material information").fill("Kayu");
  await page.getByLabel(CARE_LABEL).check();
  await page.getByRole("tab", { name: "Dimension" }).click();
  await page.getByLabel("Width (cm)", { exact: true }).fill("10");
  await page.getByLabel("Depth (cm)", { exact: true }).fill("10");
  await page.getByLabel("Height (cm)", { exact: true }).fill("10");
  await page.getByLabel("Weight (kg)", { exact: true }).fill("1");
  await page.getByLabel("Box W (cm)").fill("10");
  await page.getByLabel("Box D (cm)").fill("10");
  await page.getByLabel("Box H (cm)").fill("10");
  await page.getByLabel("Box Weight (kg)").fill("1");
  await pickChair(page, () => page.getByText("Select dimension diagram").click({ force: true }));
  await pickChair(page, () => page.getByText("Select box diagram").click({ force: true }));
  await page.getByRole("tab", { name: "Media" }).click();
  await pickChair(page, () =>
    page.getByText("Click to select images from the media library").click(),
  );

  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("tab", { name: "General" }).click();
  await expect(page.getByText("This base SKU is already used by another product.")).toBeVisible();
});

test("produk: field wajib di tab lain yang kosong membuat tab berpindah dan notifikasi tampil", async ({
  page,
}) => {
  await loginAsOwner(page);
  await uploadChair(page);

  await page.goto("/products/new");
  await page.getByLabel("Product Name").fill(`E2E Tab ${Date.now()}`);
  await page.getByLabel("SKU", { exact: true }).first().fill(`TAB${Date.now()}`);
  await choose(page, "Category", "Kursi");
  await fillVariant(page, "TAB", 0, "A");
  // Disimpan dari tab terakhir: semua field wajib di General sudah terisi.
  await page.getByRole("tab", { name: "Media" }).click();
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByText("Please fix the highlighted fields.")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Materials & Care" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByPlaceholder("Enter material information")).toBeFocused();
});

test("produk: simpan form kosong menampilkan error validasi per field", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/products/new");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Product name is required")).toBeVisible();
  await expect(page.getByText("Category is required")).toBeVisible();
});

test("produk: kartu Pricing & Inventory diringkas dari varian", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/products");
  // Detail produk hanya bisa dibuka lewat URL, jadi id seed diambil dari API admin.
  const id = await page.evaluate(
    async (url) => {
      const res = await fetch(url, { credentials: "include" });
      return ((await res.json()) as { data: { id: string }[] }).data[0]?.id;
    },
    `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api/admin/products?search=MEJA-001`,
  );
  await page.goto(`/products/${id}`);
  const card = page
    .locator(".mantine-Card-root")
    .filter({ has: page.getByText("Pricing & Inventory", { exact: true }) });
  // Seed MEJA-001: satu varian, harga 2.250.000 dengan modal 60%.
  await expect(card.getByText(/^Rp\s2\.250\.000$/)).toBeVisible();
  await expect(card.getByText(/^Rp\s1\.350\.000$/)).toBeVisible();
  await expect(card.getByText("40%", { exact: true })).toBeVisible();
});

test("produk: duplikat dari daftar menjadi draft baru, base SKU terpakai ditolak", async ({
  page,
}) => {
  await loginAsOwner(page);
  const base = `DUP${Date.now()}`;
  // Nama salinan tidak boleh memuat "Sofa Alpha": spec lain memilih produk seed lewat namanya.
  const copyName = `E2E Salinan ${Date.now()}`;

  const openDuplicate = async () => {
    await page.goto("/products");
    await page.getByPlaceholder("Search products...").fill("SOFA-001");
    await page
      .getByRole("row", { name: /SOFA-001/ })
      .getByRole("button")
      .click();
    await page.getByRole("menuitem", { name: "Duplicate" }).click();
  };

  const dialog = page.getByRole("dialog");
  await openDuplicate();
  await expect(dialog.getByLabel("Name")).toHaveValue("Sofa Alpha (Copy)");
  await dialog.getByLabel("Name").fill(copyName);
  await dialog.getByLabel("Base SKU").fill(base.toLowerCase());
  await expect(dialog.getByLabel("Base SKU")).toHaveValue(base);
  await expect(dialog.getByText(`${base}-BLK`)).toBeVisible();
  await expect(dialog.getByText(`${base}-WHT`)).toBeVisible();
  await dialog.getByRole("button", { name: "Duplicate" }).click();

  await expect(page.getByText("Product duplicated")).toBeVisible();
  await expect(page).toHaveURL(/\/products\/[0-9a-f-]+\/edit$/);
  await expect(page.getByLabel("Product Name")).toHaveValue(copyName);
  await expect(page.getByRole("combobox", { name: "Status" })).toHaveValue("Draft");
  await page.goto(page.url().replace(/\/edit$/, ""));
  await expect(page.getByRole("cell", { name: `${base}-BLK` })).toBeVisible();
  await expect(page.getByRole("cell", { name: `${base}-WHT` })).toBeVisible();

  await openDuplicate();
  await dialog.getByLabel("Base SKU").fill(base);
  await dialog.getByRole("button", { name: "Duplicate" }).click();
  await expect(dialog.getByText("This base SKU is already used by another product.")).toBeVisible();
});

test("produk: edit produk seed lalu simpan", async ({ page }) => {
  await loginAsOwner(page);
  await uploadChair(page);

  await page.goto("/products");
  await page.getByPlaceholder("Search products...").fill("KURSI-001");
  await page.getByText("Kursi Gamma").click();
  await expect(page.getByLabel("Product Name")).toHaveValue("Kursi Gamma");

  // Data seed tidak punya gambar, material, maupun dimensi: field wajib dilengkapi dulu.
  const selectImage = page.getByText("Select", { exact: true });
  for (const index of [0, 1]) {
    await pickChair(page, () => selectImage.nth(index).click({ force: true }));
  }
  await page.getByRole("tab", { name: "Materials & Care" }).click();
  await page.getByPlaceholder("Enter material information").fill("Rangka kayu");
  await expect(page.getByLabel(CARE_LABEL)).toBeChecked();
  await page.getByRole("tab", { name: "Dimension" }).click();
  for (const label of ["Width (cm)", "Depth (cm)", "Height (cm)"]) {
    await page.getByLabel(label, { exact: true }).fill("45");
  }
  await page.getByLabel("Box W (cm)").fill("50");
  await page.getByLabel("Box D (cm)").fill("50");
  await page.getByLabel("Box H (cm)").fill("50");
  await page.getByLabel("Box Weight (kg)").fill("7");
  await pickChair(page, () => page.getByText("Select dimension diagram").click({ force: true }));
  await pickChair(page, () => page.getByText("Select box diagram").click({ force: true }));
  await page.getByRole("tab", { name: "Media" }).click();
  await pickChair(page, () =>
    page.getByText("Click to select images from the media library").click(),
  );

  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Product updated")).toBeVisible();
});
