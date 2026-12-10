import type { Page } from "@playwright/test";
import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

/**
 * Perbedaan disengaja yang dinetralkan agar sisa halaman tetap dibandingkan piksel demi piksel:
 * - kolom "Items" (thumbnail varian pertama) di app lama diganti kolom "Channel" di app baru, karena
 *   DTO list order baru tidak memuat varian dan mencakup semua kanal. Kolom itu dibuang di keduanya.
 * - subtitle kartu revenue: backend baru menghitung order berbayar, bukan hanya completed.
 */
async function neutralizeOrdersList(page: Page) {
  await page.evaluate(() => {
    const headers = Array.from(document.querySelectorAll("thead th"));
    const index = headers.findIndex((th) => ["Items", "Channel"].includes(th.textContent ?? ""));
    if (index >= 0) {
      for (const row of Array.from(document.querySelectorAll("tr"))) {
        row.children[index]?.remove();
      }
    }
    for (const el of Array.from(document.querySelectorAll("p"))) {
      if (el.textContent === "Completed orders") el.textContent = "Paid orders";
    }
  });
}

async function openRowMenu(page: Page, invoice: string) {
  await page
    .getByRole("row", { name: new RegExp(invoice) })
    .getByRole("button")
    .last()
    .click();
}

test("orders list", async ({ page, app }) => {
  await useScenario(page, app, "orders-list");
  await page.goto(app.webadmin("/orders"));
  await page.getByText("SO-202611-0005").waitFor();
  await neutralizeOrdersList(page);
  await stabilize(page);
  await expect(page).toHaveScreenshot("orders-list.png", { fullPage: true });
});

test("orders empty", async ({ page, app }) => {
  await useScenario(page, app, "orders-empty");
  await page.goto(app.webadmin("/orders"));
  await page.getByText("No orders found").waitFor();
  await neutralizeOrdersList(page);
  await stabilize(page);
  await expect(page).toHaveScreenshot("orders-empty.png", { fullPage: true });
});

test("orders status tab filter", async ({ page, app }) => {
  await useScenario(page, app, "orders-list");
  await page.goto(app.webadmin("/orders"));
  await page.getByText("SO-202611-0005").waitFor();
  await page.getByRole("tab", { name: /Pending/ }).click();
  await page.waitForLoadState("networkidle");
  await neutralizeOrdersList(page);
  await stabilize(page);
  await expect(page).toHaveScreenshot("orders-filter-pending.png", { fullPage: true });
});

for (const status of ["pending", "processing", "completed", "cancelled"] as const) {
  test(`order detail ${status}`, async ({ page, app }) => {
    await useScenario(page, app, `order-${status}`);
    await page.goto(app.webadmin("/orders/ord-1"));
    await page.getByText("Order #SO-202611-0005").first().waitFor();
    await stabilize(page);
    await expect(page).toHaveScreenshot(`order-detail-${status}.png`, { fullPage: true });
  });
}

test("order detail completed review step", async ({ page, app }) => {
  await useScenario(page, app, "order-completed");
  await page.goto(app.webadmin("/orders/ord-1"));
  await page.getByText("Order #SO-202611-0005").first().waitFor();
  await page.getByRole("button", { name: /Review/ }).click();
  await page.getByText("Shipping address").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("order-detail-review.png", { fullPage: true });
});

test("order ship modal", async ({ page, app }) => {
  await useScenario(page, app, "orders-list");
  await page.goto(app.webadmin("/orders"));
  await page.getByText("SO-202611-0004").waitFor();
  await openRowMenu(page, "SO-202611-0004");
  await page.getByRole("menuitem", { name: "Mark as shipped" }).click();
  await page.getByRole("dialog").getByLabel("Tracking number").waitFor();
  await neutralizeOrdersList(page);
  await stabilize(page);
  await expect(page).toHaveScreenshot("order-ship-modal.png", { fullPage: true });
});

for (const [name, item] of [
  ["invoice", "Print invoice"],
  ["label", "Print label"],
] as const) {
  test(`order print ${name} modal`, async ({ page, app }) => {
    await useScenario(page, app, "orders-list");
    await page.goto(app.webadmin("/orders"));
    await page.getByText("SO-202611-0004").waitFor();
    await openRowMenu(page, "SO-202611-0004");
    await page.getByRole("menuitem", { name: item }).click();
    await page.getByRole("dialog").getByText("SO-202611-0005").first().waitFor();
    await neutralizeOrdersList(page);
    await stabilize(page);
    await expect(page).toHaveScreenshot(`order-print-${name}.png`, { fullPage: true });
  });
}

test("order sales form empty", async ({ page, app }) => {
  await useScenario(page, app, "order-sales-form");
  await page.goto(app.webadmin("/order-sales"));
  await page.getByRole("button", { name: /Create order/ }).waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("order-sales-empty.png", { fullPage: true });
});

async function fillOrderSales(page: Page) {
  await page.getByRole("button", { name: "Select customer" }).click();
  await page.getByRole("dialog").getByText("Siti Rahmawati").click();
  await page.getByLabel("Street / building / apartment *").fill("Jl. Melati No. 8");
  await page.getByRole("combobox", { name: "City *" }).fill("Bandung");
  await page.getByRole("combobox", { name: "Province *" }).fill("Jawa Barat");
  await page.getByLabel("Post code *").fill("40115");
  await page.getByPlaceholder("Select product").click();
  await page.getByRole("option", { name: /Oslo Sofa - Grey/ }).click();
  await page.getByText("Rp 150.000").first().waitFor();
}

test("order sales form filled", async ({ page, app }) => {
  await useScenario(page, app, "order-sales-form");
  await page.goto(app.webadmin("/order-sales"));
  await fillOrderSales(page);
  await stabilize(page);
  await expect(page).toHaveScreenshot("order-sales-filled.png", { fullPage: true });
});

test("order created modal", async ({ page, app }) => {
  await useScenario(page, app, "order-sales-form");
  await page.goto(app.webadmin("/order-sales"));
  await fillOrderSales(page);
  await page.getByRole("button", { name: /Create order/ }).click();
  await page.getByRole("dialog").getByText("SO-202611-0006").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("order-created-modal.png", { fullPage: true });
});
