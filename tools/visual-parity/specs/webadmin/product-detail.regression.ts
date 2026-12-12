// Detail produk (K50): backpanel lama selalu "—" di kartu Pricing & Inventory dan di kolom Stock
// tabel varian, jadi halaman ini dibanding ke app baru.
import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("product detail", async ({ page, app }) => {
  await useScenario(page, app, "product-detail");
  await page.goto(app.webadmin("/products/prod-1"));
  await page.getByText("Product Information").waitFor();
  await page.getByText("SOFA001-SAND").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("product-detail.png", { fullPage: true });
});
