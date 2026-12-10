import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("pages landing list", async ({ page, app }) => {
  await useScenario(page, app, "pages-full");
  await page.goto(app.webadmin("/pages/landing"));
  await page.getByText("Furniture made to live with").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("pages-landing.png", { fullPage: true });
});

test("pages landing empty", async ({ page, app }) => {
  await useScenario(page, app, "pages-empty");
  await page.goto(app.webadmin("/pages/landing"));
  await page.getByText("Main Hero").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("pages-landing-empty.png", { fullPage: true });
});

test("pages main hero editor", async ({ page, app }) => {
  await useScenario(page, app, "pages-full");
  await page.goto(app.webadmin("/pages/landing/mainHero"));
  await page.getByText("Edit the Main Hero section").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("pages-hero-editor.png", { fullPage: true });
});

test("pages craftmanship editor", async ({ page, app }) => {
  await useScenario(page, app, "pages-full");
  await page.goto(app.webadmin("/pages/landing/craftmanship"));
  await page.getByText("Edit the Craftmanship section").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("pages-craftmanship-editor.png", { fullPage: true });
});

test("pages signature editor", async ({ page, app }) => {
  await useScenario(page, app, "pages-full");
  await page.goto(app.webadmin("/pages/landing/signatureCollection"));
  await page.getByText("Edit the Signature Collection section").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("pages-signature-editor.png", { fullPage: true });
});

test("pages faq", async ({ page, app }) => {
  await useScenario(page, app, "pages-full");
  await page.goto(app.webadmin("/pages/faq"));
  await page.getByText("How long does delivery take?").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("pages-faq.png", { fullPage: true });
});

test("pages faq empty", async ({ page, app }) => {
  await useScenario(page, app, "pages-empty");
  await page.goto(app.webadmin("/pages/faq"));
  await page
    .getByText("Manage frequently asked questions and their topic categories")
    .first()
    .waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("pages-faq-empty.png", { fullPage: true });
});

test("pages assembly", async ({ page, app }) => {
  await useScenario(page, app, "pages-full");
  await page.goto(app.webadmin("/pages/assembly"));
  await page.getByText("sofa-assembly.pdf").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("pages-assembly.png", { fullPage: true });
});

test("pages contract", async ({ page, app }) => {
  await useScenario(page, app, "pages-full");
  await page.goto(app.webadmin("/pages/contract"));
  await page.getByText("Hotel Lobby").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("pages-contract.png", { fullPage: true });
});
