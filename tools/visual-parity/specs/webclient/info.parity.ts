import type { Page } from "@playwright/test";
import { stabilize, useClientScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

const PDF = {
  name: "cv.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"),
};

const CMS_PAGES = ["faq", "care", "shipping", "returns", "assembly", "contract"] as const;

for (const slug of CMS_PAGES) {
  test(`info ${slug} with content`, async ({ page, app }) => {
    await useClientScenario(page, app, "wc-info");
    await page.goto(app.webclient(`/info/${slug}`));
    await stabilize(page);
    await expect(page).toHaveScreenshot(`info-${slug}.png`, { fullPage: true });
  });
}

for (const slug of ["faq", "assembly", "contract"] as const) {
  test(`info ${slug} empty`, async ({ page, app }) => {
    await useClientScenario(page, app, "wc-info-empty");
    await page.goto(app.webclient(`/info/${slug}`));
    await stabilize(page);
    await expect(page).toHaveScreenshot(`info-${slug}-empty.png`, { fullPage: true });
  });
}

for (const slug of ["terms", "privacy"] as const) {
  test(`info ${slug} static`, async ({ page, app }) => {
    await useClientScenario(page, app, "wc-shell");
    await page.goto(app.webclient(`/info/${slug}`));
    await stabilize(page);
    await expect(page).toHaveScreenshot(`info-${slug}.png`, { fullPage: true });
  });
}

test("info faq with an opened question", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info");
  await page.goto(app.webclient("/info/faq"));
  await page.getByText("How long does delivery take?").click();
  await stabilize(page);
  await expect(page).toHaveScreenshot("info-faq-open.png", { fullPage: true });
});

test("info unknown slug is not found", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shell");
  await page.goto(app.webclient("/info/tidak-ada"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("info-notfound.png", { fullPage: true });
});

test("career list", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info");
  await page.goto(app.webclient("/info/career"));
  await expect(page.getByText("Furniture Designer")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("career-list.png", { fullPage: true });
});

test("career with no open positions", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info-empty");
  await page.goto(app.webclient("/info/career"));
  await expect(page.getByText(/no open positions/)).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("career-empty.png", { fullPage: true });
});

test("career when positions cannot be loaded", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info-career-failed");
  await page.goto(app.webclient("/info/career"));
  await expect(page.getByText(/unavailable right now/)).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("career-failed.png", { fullPage: true });
});

test("career position opened", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info");
  await page.goto(app.webclient("/info/career"));
  await page.getByRole("button", { name: /Furniture Designer/ }).click();
  await expect(page.getByText("Health cover and a materials allowance.")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("career-open.png", { fullPage: true });
});

test("career application validation errors", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info");
  await page.goto(app.webclient("/info/career"));
  await page.getByRole("button", { name: "Send Application" }).click();
  await expect(page.getByText("Full name is required")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("career-validation.png", { fullPage: true });
});

test("career application sent", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info");
  await page.goto(app.webclient("/info/career"));
  await page.getByRole("button", { name: /Furniture Designer/ }).click();
  await page.getByLabel("Full Name").fill("Dewi Lestari");
  await page.getByLabel("Email Address", { exact: true }).fill("dewi@example.com");
  await page.getByLabel("Phone Number").fill("081234567890");
  await page.locator('input[type="file"]').setInputFiles(PDF);
  await page.getByRole("button", { name: "Send Application" }).click();
  await expect(page.getByText("Thank You")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("career-sent.png", { fullPage: true });
});

test("career application rejected by the server", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info-career-rejected");
  await page.goto(app.webclient("/info/career"));
  await page.getByLabel("Full Name").fill("Dewi Lestari");
  await page.getByLabel("Email Address", { exact: true }).fill("dewi@example.com");
  await page.getByLabel("Phone Number").fill("081234567890");
  await page.getByRole("button", { name: "Send Application" }).click();
  await expect(page.getByText("job not found")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("career-rejected.png", { fullPage: true });
});

test("catalogue page", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info");
  await page.goto(app.webclient("/info/catalogue"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("catalogue.png", { fullPage: true });
});

test("catalogue validation errors", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info");
  await page.goto(app.webclient("/info/catalogue"));
  await page.getByRole("button", { name: "Download Catalogue" }).click();
  await expect(page.getByText("First name is required")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("catalogue-validation.png", { fullPage: true });
});

test("catalogue request sent", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info");
  // Setelah sukses, halaman pindah ke berkas katalog setelah jeda; berkasnya tidak disediakan harness.
  // Website lama mengunduh dari /downloads, webclient baru dari `fileUrl` fixture.
  await page.route("**/downloads/khena-catalogue.pdf", (route) => route.fulfill({ status: 204 }));
  await page.route("**/assets/khena-catalogue.pdf", (route) => route.fulfill({ status: 204 }));
  await page.goto(app.webclient("/info/catalogue"));
  await page.getByLabel("First Name").fill("Dewi");
  await page.getByLabel("Last Name").fill("Lestari");
  await page.getByLabel("Email", { exact: true }).fill("dewi@example.com");
  await page.getByLabel("Country").fill("Indonesia");
  await page.getByLabel("Industry").selectOption("Architecture");
  await page.getByRole("checkbox", { name: /Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Download Catalogue" }).click();
  await expect(page.getByText("Thank You")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("catalogue-sent.png", { fullPage: true });
});

// Teks batas lampiran berbeda (lama 10 MB, baru 5 MB mengikuti backend): diabaikan di screenshot.
const attachmentHint = (page: Page) => page.getByText(/Optional — image, PDF/);

test("contact page", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info");
  await page.goto(app.webclient("/contact"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("contact.png", {
    fullPage: true,
    mask: [attachmentHint(page)],
  });
});

test("contact validation errors", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info");
  await page.goto(app.webclient("/contact"));
  await page.getByRole("button", { name: "Send Message" }).click();
  await expect(page.getByText("Full name is required")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("contact-validation.png", {
    fullPage: true,
    mask: [attachmentHint(page)],
  });
});

test("contact message sent", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-info");
  await page.goto(app.webclient("/contact"));
  await page.getByLabel("Full Name").fill("Dewi Lestari");
  await page.getByLabel("Email Address", { exact: true }).fill("dewi@example.com");
  await page.getByLabel("Phone Number").fill("081234567890");
  await page.getByLabel("Subject").fill("Custom sofa");
  await page.getByLabel("Your Message").fill("Do you make sofas in custom sizes?");
  await page.getByRole("button", { name: "Send Message" }).click();
  await expect(page.getByText("Your message has been sent.")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("contact-sent.png", {
    fullPage: true,
    mask: [attachmentHint(page)],
  });
});

test("showroom page", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shell");
  await page.goto(app.webclient("/showroom"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("showroom.png", { fullPage: true });
});
