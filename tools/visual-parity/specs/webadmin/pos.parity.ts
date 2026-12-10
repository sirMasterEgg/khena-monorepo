import type { Page } from "@playwright/test";
import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

/**
 * Perbedaan disengaja yang dinetralkan: backend baru tidak punya filter kategori maupun paginasi
 * katalog kasir (maksimal 20 hasil), jadi dropdown kategori dan tombol "Load more" app lama disembunyikan.
 */
async function neutralizePos(page: Page) {
  await page.evaluate(() => {
    for (const el of Array.from(document.querySelectorAll(".mantine-Select-root"))) {
      (el as HTMLElement).style.display = "none";
    }
    for (const b of Array.from(document.querySelectorAll("button"))) {
      if (b.textContent?.trim() === "Load more") (b as HTMLElement).style.display = "none";
    }
  });
}

async function fillCart(page: Page) {
  await page.getByText("Sofa Minimalis - Abu-abu").first().click();
  await page.getByText("Kursi Makan - Hitam").first().click();
  await page.getByText("Kursi Makan - Hitam").first().click();
}

test("pos empty cart", async ({ page, app }) => {
  await useScenario(page, app, "pos-full");
  await page.goto(app.webadmin("/pos"));
  await page.getByText("Sofa Minimalis - Abu-abu").first().waitFor();
  await neutralizePos(page);
  await stabilize(page);
  await expect(page).toHaveScreenshot("pos-empty-cart.png", { fullPage: true });
});

test("pos no products", async ({ page, app }) => {
  await useScenario(page, app, "pos-empty");
  await page.goto(app.webadmin("/pos"));
  await page.getByText("No products found").waitFor();
  await neutralizePos(page);
  await stabilize(page);
  await expect(page).toHaveScreenshot("pos-no-products.png", { fullPage: true });
});

test("pos cart with items", async ({ page, app }) => {
  await useScenario(page, app, "pos-full");
  await page.goto(app.webadmin("/pos"));
  await page.getByText("Sofa Minimalis - Abu-abu").first().waitFor();
  await fillCart(page);
  await neutralizePos(page);
  await stabilize(page);
  await expect(page).toHaveScreenshot("pos-cart.png", { fullPage: true });
});

test("pos payment modal", async ({ page, app }) => {
  await useScenario(page, app, "pos-full");
  await page.goto(app.webadmin("/pos"));
  await page.getByText("Sofa Minimalis - Abu-abu").first().waitFor();
  await fillCart(page);
  await page.getByRole("button", { name: /^Charge/ }).click();
  await page.getByRole("dialog").getByText("Amount due").waitFor();
  await neutralizePos(page);
  await stabilize(page);
  await expect(page).toHaveScreenshot("pos-payment.png", { fullPage: true });
});

test("pos receipt", async ({ page, app }) => {
  await useScenario(page, app, "pos-full");
  await page.goto(app.webadmin("/pos"));
  await page.getByText("Sofa Minimalis - Abu-abu").first().waitFor();
  await fillCart(page);
  await page.getByRole("button", { name: /^Charge/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cash" }).click();
  await page.getByRole("dialog").getByText("POS-202612-0001").waitFor();
  await page.addStyleTag({ content: ".mantine-Notifications-root{display:none!important}" });
  await neutralizePos(page);
  await stabilize(page);
  await expect(page).toHaveScreenshot("pos-receipt.png", { fullPage: true });
});
