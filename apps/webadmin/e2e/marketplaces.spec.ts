import { expect, type Page, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

const SKU = "KURSI-001-BLK";

async function logOrder(page: Page, orderId: string) {
  await page.getByRole("button", { name: "Log order" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Date").fill("02 Dec 2026");
  await dialog.getByLabel("Order ID").fill(orderId);
  await dialog.getByLabel("Buyer name").fill("Pembeli E2E");
  await dialog.getByLabel("SKU").click();
  await dialog.getByLabel("SKU").fill(SKU);
  await page
    .getByRole("option", { name: new RegExp(SKU) })
    .first()
    .click();
  await dialog.getByRole("button", { name: "Add item" }).click();
  await expect(dialog.getByText("No items yet")).toBeHidden();
  await dialog.getByRole("button", { name: "Log order" }).click();
}

test("marketplaces: catat order lalu duplikat ditolak, hapus order", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/marketplaces");
  const orderId = `E2E-${Date.now()}`;

  await logOrder(page, orderId);
  await expect(page.getByText("Marketplace order logged")).toBeVisible();
  await expect(page.getByText(orderId).first()).toBeVisible();

  // order_id yang sama untuk marketplace yang sama ditolak server.
  await logOrder(page, orderId);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("Marketplace order logged")).toHaveCount(1);
  await page.keyboard.press("Escape");

  // Toast menutupi tombol aksi baris; sembunyikan agar klik tidak terhalang.
  await page.addStyleTag({ content: ".mantine-Notifications-root{display:none!important}" });
  const row = page.getByRole("row", { name: new RegExp(orderId) });
  await row.getByRole("button").last().click();
  await page
    .getByRole("button", { name: /^Delete/ })
    .last()
    .click();
  await expect(page.getByText(orderId)).toHaveCount(0);
});

test("marketplaces: template CSV terunduh dan import CSV melaporkan hasil per baris", async ({
  page,
}) => {
  await loginAsOwner(page);
  await page.goto("/marketplaces");

  await page.getByRole("button", { name: "Import" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Download template" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.csv$/);

  const stamp = Date.now();
  const csv =
    "marketplace,date,order_id,buyer_name,variant_sku,quantity,revenue\n" +
    `shopee,2026-12-02,IMP-${stamp},Ani,${SKU},1,700000\n` +
    `shopee,2026-12-02,IMP-${stamp}-X,Budi,TIDAK-ADA,1,1000\n`;
  await page.getByRole("button", { name: "Import" }).click();
  await page.getByRole("menuitem", { name: "Import CSV" }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "orders.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await expect(page.getByText(`IMP-${stamp}`).first()).toBeVisible();
});
