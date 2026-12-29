import { expect, type Page, test } from "@playwright/test";
import { ensureCatalogue } from "./helpers/admin";

// Lowongan contoh "Sample Furniture Designer" berasal dari seed backend (`--sample`).
// Lampiran file (CV, lampiran kontak) disimpan di object storage S3/MinIO. Spec yang mengirim file
// hanya berjalan bila `E2E_OBJECT_STORAGE=1` (MinIO tersedia di :9010).
const hasObjectStorage = process.env.E2E_OBJECT_STORAGE === "1";

const PDF = {
  name: "cv.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"),
};

test("halaman CMS yang belum diisi menampilkan keadaan kosong tanpa error", async ({ page }) => {
  await page.goto("/info/faq");
  await expect(
    page.getByRole("heading", { level: 1, name: "Frequently Asked Questions" }),
  ).toBeVisible();
});

test("halaman statis terms dan privacy tampil, slug tak dikenal 404", async ({ page }) => {
  await page.goto("/info/terms");
  await expect(page.getByRole("heading", { level: 1, name: "Terms & Conditions" })).toBeVisible();
  await page.goto("/info/privacy");
  await expect(page.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeVisible();
  const response = await page.goto("/info/tidak-ada");
  expect(response?.status()).toBe(404);
});

test("karier: lowongan dari API tampil dan detail dimuat saat dibuka", async ({ page }) => {
  await page.goto("/info/career");
  const job = page.getByRole("button", { name: /Sample Furniture Designer/ });
  await expect(job).toBeVisible();
  await job.click();
  await expect(page.getByText("Design pieces that last.")).toBeVisible();
  await expect(page.getByText("Applying for: Sample Furniture Designer")).toBeVisible();
});

test("karier: lamaran untuk satu lowongan tanpa CV terkirim", async ({ page }) => {
  await page.goto("/info/career");
  await page.getByRole("button", { name: /Sample Furniture Designer/ }).click();
  await page.getByLabel("Full Name").fill("Dewi Lestari");
  await page.getByLabel("Email Address", { exact: true }).fill("dewi.karier@example.com");
  await page.getByLabel("Phone Number").fill("081234567890");
  await page.getByLabel("Note (optional)").fill("Looking forward to hearing from you.");
  await page.getByRole("button", { name: "Send Application" }).click();
  await expect(page.getByText("Thank You")).toBeVisible();
});

test("karier: lamaran dengan CV PDF terkirim", async ({ page }) => {
  test.skip(!hasObjectStorage, "butuh MinIO di :9010 (E2E_OBJECT_STORAGE=1)");
  await page.goto("/info/career");
  await page.getByLabel("Full Name").fill("Budi Santoso");
  await page.getByLabel("Email Address", { exact: true }).fill("budi.karier@example.com");
  await page.getByLabel("Phone Number").fill("081234567891");
  await page.locator('input[type="file"]').setInputFiles(PDF);
  await page.getByRole("button", { name: "Send Application" }).click();
  await expect(page.getByText("Thank You")).toBeVisible();
});

test("karier: form kosong menampilkan pesan validasi dan tidak terkirim", async ({ page }) => {
  await page.goto("/info/career");
  await page.getByRole("button", { name: "Send Application" }).click();
  await expect(page.getByText("Full name is required")).toBeVisible();
  await expect(page.getByText("Email is required")).toBeVisible();
  await expect(page.getByText("Thank You")).toHaveCount(0);
});

test("karier: lampiran dengan tipe tak didukung ditolak di form", async ({ page }) => {
  await page.goto("/info/career");
  await page.locator('input[type="file"]').setInputFiles({
    name: "cv.exe",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("MZ"),
  });
  await expect(page.getByText(/is not a supported file type/)).toBeVisible();
});

test("lampiran palsu ditolak dari isinya: exe bernama .pdf dan gambar untuk CV", async ({
  page,
}) => {
  const fake = { name: "cv.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ palsu") };
  const jpeg = {
    name: "cv.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from([0xff, 0xd8, 0xff]),
  };
  await page.goto("/info/career");
  for (const file of [fake, jpeg]) {
    await page.locator('input[type="file"]').setInputFiles(file);
    await expect(page.getByText(/is not a supported file type/)).toBeVisible();
    await expect(page.getByText("Attach CV")).toBeVisible();
  }
  await page.goto("/contact");
  await page.locator('input[type="file"]').setInputFiles(fake);
  await expect(page.getByText("File must be a PDF, DOC, DOCX, JPG, or PNG")).toBeVisible();
});

test("kontak: pesan tanpa lampiran terkirim", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel("Full Name").fill("Dewi Lestari");
  await page.getByLabel("Email Address", { exact: true }).fill("dewi.kontak@example.com");
  await page.getByLabel("Phone Number").fill("081234567890");
  await page.getByLabel("Subject").fill("Custom sofa");
  await page.getByLabel("Your Message").fill("Do you make sofas in custom sizes?");
  await page.getByRole("button", { name: "Send Message" }).click();
  await expect(page.getByText("Your message has been sent.")).toBeVisible();
  // Form dikosongkan setelah terkirim.
  await expect(page.getByLabel("Subject")).toHaveValue("");
});

test("kontak: pesan dengan lampiran PDF terkirim", async ({ page }) => {
  test.skip(!hasObjectStorage, "butuh MinIO di :9010 (E2E_OBJECT_STORAGE=1)");
  await page.goto("/contact");
  await page.getByLabel("Full Name").fill("Dewi Lestari");
  await page.getByLabel("Email Address", { exact: true }).fill("dewi.lampiran@example.com");
  await page.getByLabel("Phone Number").fill("081234567890");
  await page.getByLabel("Subject").fill("Floor plan");
  await page.getByLabel("Your Message").fill("Attached is our floor plan.");
  await page.locator('input[type="file"]').setInputFiles(PDF);
  await page.getByRole("button", { name: "Send Message" }).click();
  await expect(page.getByText("Your message has been sent.")).toBeVisible();
});

test("kontak: form kosong menampilkan pesan validasi dan tidak terkirim", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: "Send Message" }).click();
  await expect(page.getByText("Full name is required")).toBeVisible();
  await expect(page.getByText("Message is required")).toBeVisible();
  await expect(page.getByText("Your message has been sent.")).toHaveCount(0);
});

// Katalog diupload lewat CMS, jadi butuh MinIO (sama seperti spec Media Library webadmin).
// Tampilan saat katalog belum ada diuji regresi parity (DB e2e dipakai bersama).
test.describe("katalog", () => {
  test.beforeEach(async ({ request }) => {
    await ensureCatalogue(request);
  });

  async function fillLead(page: Page, email: string) {
    await page.goto("/info/catalogue");
    await page.getByLabel("First Name").fill("Dewi");
    await page.getByLabel("Last Name").fill("Lestari");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Country").fill("Indonesia");
    await page.getByLabel("Industry").selectOption("Architecture");
  }

  test("meta dari CMS tampil dan permintaan katalog mengunduh PDF-nya", async ({ page }) => {
    // Navigasi ke PDF dijawab 204 supaya halaman tetap.
    await page.route("**/pages/catalogue/file/**", (route) => route.fulfill({ status: 204 }));
    await fillLead(page, "dewi.katalog@example.com");
    await expect(page.getByText("3 Pages")).toBeVisible();
    await expect(page.getByRole("definition").filter({ hasText: "KB" })).toBeVisible();
    await page.getByRole("checkbox", { name: /Privacy Policy/ }).check();
    const download = page.waitForRequest("**/pages/catalogue/file/**");
    await page.getByRole("button", { name: "Download Catalogue" }).click();
    await expect(page.getByText("Thank You")).toBeVisible();
    expect((await download).url()).toMatch(/\.pdf$/);
  });

  test("tanpa persetujuan privasi tidak terkirim", async ({ page }) => {
    await fillLead(page, "dewi.privasi@example.com");
    await page.getByRole("button", { name: "Download Catalogue" }).click();
    await expect(page.getByText("Please accept the privacy policy to continue")).toBeVisible();
    await expect(page.getByText("Thank You")).toHaveCount(0);
  });
});

test("newsletter: langganan dari footer berhasil, email tidak valid ditolak", async ({ page }) => {
  await page.goto("/about");
  const footer = page.getByRole("contentinfo");
  await footer.getByLabel("Email address", { exact: true }).fill("bukan-email");
  await footer.getByRole("button", { name: /subscribe/i }).click();
  await expect(page.getByText("Enter a valid email address")).toBeVisible();

  await footer.getByLabel("Email address", { exact: true }).fill("langganan@example.com");
  await footer.getByRole("button", { name: /subscribe/i }).click();
  await expect(page.getByText("Thanks for subscribing to Khena.")).toBeVisible();
});
