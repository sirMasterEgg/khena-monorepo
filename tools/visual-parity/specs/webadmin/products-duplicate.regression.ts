// Modal Duplicate product (K42): tidak ada di backpanel lama, jadi dibanding ke app baru.
import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("product duplicate modal with sku preview", async ({ page, app }) => {
  await useScenario(page, app, "products-duplicate");
  await page.goto(app.webadmin("/products"));
  const row = page.getByRole("row", { name: /Aurora Sofa/ });
  await row.getByRole("button").click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Base SKU").fill("SOFA900");
  await dialog.getByText("SOFA900-SAND").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("duplicate-modal.png", { fullPage: true });
});
