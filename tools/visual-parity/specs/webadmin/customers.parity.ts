import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

/** Backpanel lama menampilkan keterangan "data dummy" di riwayat order; di app baru data nyata, jadi keterangan itu sengaja dihapus. */
async function hideLegacyDummyCaption(page: import("@playwright/test").Page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll("p")) {
      if (el.textContent?.includes("masih dummy")) el.remove();
    }
  });
}

test("customers list", async ({ page, app }) => {
  await useScenario(page, app, "customers-full");
  await page.goto(app.webadmin("/customers"));
  await page.getByText("Siti Rahmawati").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("customers-list.png", { fullPage: true });
});

test("customers empty", async ({ page, app }) => {
  await useScenario(page, app, "customers-empty");
  await page.goto(app.webadmin("/customers"));
  await page.getByText("Total Customers").waitFor();
  await page.waitForLoadState("networkidle");
  await stabilize(page);
  await expect(page).toHaveScreenshot("customers-empty.png", { fullPage: true });
});

test("customers segment filter vip", async ({ page, app }) => {
  await useScenario(page, app, "customers-full");
  await page.goto(app.webadmin("/customers"));
  await page.getByText("Siti Rahmawati").waitFor();
  await page.getByRole("tab", { name: /VIP/ }).click();
  await page.waitForLoadState("networkidle");
  await stabilize(page);
  await expect(page).toHaveScreenshot("customers-vip.png", { fullPage: true });
});

test("customer detail with order history", async ({ page, app }) => {
  await useScenario(page, app, "customers-full");
  await page.goto(app.webadmin("/customers/cus-1"));
  await page.getByText("ORD-cus-1001").waitFor();
  await hideLegacyDummyCaption(page);
  await stabilize(page);
  await expect(page).toHaveScreenshot("customer-detail.png", { fullPage: true });
});

test("customer detail without orders", async ({ page, app }) => {
  await useScenario(page, app, "customers-no-orders");
  await page.goto(app.webadmin("/customers/cus-4"));
  await page.getByText("No orders yet").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("customer-detail-empty.png", { fullPage: true });
});

test("customer add modal", async ({ page, app }) => {
  await useScenario(page, app, "customers-full");
  await page.goto(app.webadmin("/customers"));
  await page.getByRole("button", { name: "Add Customer" }).first().click();
  await page.getByRole("dialog").getByLabel("Full name").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("customer-add-modal.png", { fullPage: true });
});

test("customer edit modal", async ({ page, app }) => {
  await useScenario(page, app, "customers-full");
  await page.goto(app.webadmin("/customers/cus-1"));
  await page.getByText("ORD-cus-1001").waitFor();
  await hideLegacyDummyCaption(page);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("dialog").getByLabel("Full name").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("customer-edit-modal.png", { fullPage: true });
});
