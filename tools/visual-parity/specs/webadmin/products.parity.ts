import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("products list first page", async ({ page, app }) => {
  await useScenario(page, app, "products-list");
  await page.goto(app.webadmin("/products"));
  await page.getByText("Aurora Sofa").waitFor();
  await page.getByText("Total Inventory").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("products-list.png", { fullPage: true });
});

test("products list empty", async ({ page, app }) => {
  await useScenario(page, app, "products-empty");
  await page.goto(app.webadmin("/products"));
  await page.getByText("No products found").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("products-empty.png", { fullPage: true });
});

test("products import result with one success and one failure", async ({ page, app }) => {
  await useScenario(page, app, "products-import");
  await page.goto(app.webadmin("/products"));
  await page.getByText("Aurora Sofa").waitFor();
  await page.getByRole("button", { name: "Import" }).click();
  await page.getByRole("dialog").getByText("Import products").waitFor();
  await page.locator('input[type="file"]').setInputFiles({
    name: "products.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("baseSku,name\nSOFA100,Sofa\nCHAIR200,Chair\n"),
  });
  await page.getByRole("button", { name: "Upload" }).click();
  await page.getByText(/^1 (sukses|succeeded), 1 (gagal|failed) (dari|out of) 2 total$/).waitFor();
  await stabilize(page);
  // Teks hasil impor berbahasa Inggris di app baru, Indonesia di app lama: hanya baris ini di-mask.
  await expect(page).toHaveScreenshot("products-import.png", {
    fullPage: true,
    mask: [page.getByText(/^1 (sukses|succeeded), 1 (gagal|failed) (dari|out of) 2 total$/)],
  });
});

test("product detail", async ({ page, app }) => {
  await useScenario(page, app, "product-detail");
  await page.goto(app.webadmin("/products/prod-1"));
  await page.getByText("Product Information").waitFor();
  await page.getByText("SOFA001-SAND").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("product-detail.png", { fullPage: true });
});

test("product editor create tabs", async ({ page, app }) => {
  await useScenario(page, app, "product-editor");
  await page.goto(app.webadmin("/products/new"));
  await page.getByText("Product Information").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("product-create-general.png", { fullPage: true });

  await page.getByRole("tab", { name: "Materials & Care" }).click();
  await page.getByText("Wipe with a soft dry cloth").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("product-create-materials.png", { fullPage: true });

  await page.getByRole("tab", { name: "Dimension" }).click();
  await page.getByLabel("Width (cm)").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("product-create-dimension.png", { fullPage: true });

  await page.getByRole("tab", { name: "Media" }).click();
  await stabilize(page);
  await expect(page).toHaveScreenshot("product-create-media.png", { fullPage: true });
});

test("product editor edit with three variants", async ({ page, app }) => {
  await useScenario(page, app, "product-editor");
  await page.goto(app.webadmin("/products/prod-1/edit"));
  await page.getByText("Variant & Finishes").waitFor();
  await page.waitForFunction(
    () =>
      (document.querySelector('input[placeholder="Enter product name"]') as HTMLInputElement)
        ?.value === "Aurora Sofa",
  );
  // Nilai Select (warna varian) ada di value input, bukan teks yang terlihat.
  await page.locator('input[value="Sand Linen - Matte"]').waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("product-edit-general.png", { fullPage: true });

  await page.getByRole("tab", { name: "Media" }).click();
  await stabilize(page);
  await expect(page).toHaveScreenshot("product-edit-media.png", { fullPage: true });
});
