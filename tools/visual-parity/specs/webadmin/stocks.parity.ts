import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("stocks full", async ({ page, app }) => {
  await useScenario(page, app, "stocks-full");
  await page.goto(app.webadmin("/stocks"));
  await page.getByText("Reorder list").waitFor();
  await page.getByText("Stock correction").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("stocks-full.png", { fullPage: true });
});

test("stocks empty", async ({ page, app }) => {
  await useScenario(page, app, "stocks-empty");
  await page.goto(app.webadmin("/stocks"));
  await page.getByText("No stock activity yet").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("stocks-empty.png", { fullPage: true });
});

test("stocks import modal with mixed result", async ({ page, app }) => {
  await useScenario(page, app, "stocks-full");
  await page.goto(app.webadmin("/stocks"));
  await page.getByRole("button", { name: "Import CSV" }).click();
  await page.getByRole("dialog").waitFor();
  await page.locator('input[type="file"]').setInputFiles({
    name: "adjust.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("sku,adjustment_type,quantity,reason\nCHR-001-BLK,in,10,x\n"),
  });
  await page.getByRole("button", { name: "Upload" }).click();
  await page.getByText(/^1 (sukses|succeeded), 2 (gagal|failed) (dari|out of) 3 total$/).waitFor();
  await stabilize(page);
  // Teks hasil impor berbahasa Inggris di app baru, Indonesia di app lama: hanya baris ini di-mask.
  await expect(page).toHaveScreenshot("stocks-import-result.png", {
    fullPage: true,
    mask: [page.getByText(/^1 (sukses|succeeded), 2 (gagal|failed) (dari|out of) 3 total$/)],
  });
});

test("stocks activity modal", async ({ page, app }) => {
  await useScenario(page, app, "stocks-full");
  await page.goto(app.webadmin("/stocks"));
  await page.getByText("View all (7)").click();
  await page.getByRole("dialog").getByText("Stock activity").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("stocks-activity-modal.png", { fullPage: true });
});
