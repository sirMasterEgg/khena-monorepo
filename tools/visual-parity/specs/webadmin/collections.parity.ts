import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("collections list", async ({ page, app }) => {
  await useScenario(page, app, "collections-list");
  await page.goto(app.webadmin("/collections"));
  await page.getByText("Scandinavian Calm").waitFor();
  await page.getByText("Total Collections").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("collections-list.png", { fullPage: true });
});

test("collections list empty", async ({ page, app }) => {
  await useScenario(page, app, "collections-empty");
  await page.goto(app.webadmin("/collections"));
  await page.getByText("No collections found").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("collections-empty.png", { fullPage: true });
});

test("collection detail with four items", async ({ page, app }) => {
  await useScenario(page, app, "collection-detail");
  await page.goto(app.webadmin("/collections/col-a"));
  await page.getByText("SOFA002-GREY").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("collection-detail.png", { fullPage: true });
});

test("collection editor create", async ({ page, app }) => {
  await useScenario(page, app, "collection-editor");
  await page.goto(app.webadmin("/collections/new"));
  await page.getByText("Collection Information").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("collection-create.png", { fullPage: true });
});

test("collection editor edit", async ({ page, app }) => {
  await useScenario(page, app, "collection-editor");
  await page.goto(app.webadmin("/collections/col-a/edit"));
  await page.getByText("Aurora Sofa — SOFA001-SAND").waitFor();
  await page.waitForFunction(
    () =>
      (document.querySelector('input[placeholder="Collection name"]') as HTMLInputElement)
        ?.value === "Modern Living",
  );
  await stabilize(page);
  await expect(page).toHaveScreenshot("collection-edit.png", { fullPage: true });
});
