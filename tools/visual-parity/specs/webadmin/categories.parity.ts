import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("categories list", async ({ page, app }) => {
  await useScenario(page, app, "categories-list");
  await page.goto(app.webadmin("/categories"));
  await page.getByText("Coffee Tables").waitFor();
  await page.getByText("Total Categories").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("categories-list.png", { fullPage: true });
});

test("categories list empty", async ({ page, app }) => {
  await useScenario(page, app, "categories-empty");
  await page.goto(app.webadmin("/categories"));
  await page.getByText("No categories found").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("categories-empty.png", { fullPage: true });
});

test("categories list filtered by published", async ({ page, app }) => {
  await useScenario(page, app, "categories-published");
  await page.goto(app.webadmin("/categories?status=published"));
  await page.getByText("Coffee Tables").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("categories-published.png", { fullPage: true });
});

test("category editor create", async ({ page, app }) => {
  await useScenario(page, app, "category-editor");
  await page.goto(app.webadmin("/categories/new"));
  await page.getByText("Category Information").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("category-create.png", { fullPage: true });
});

test("category editor edit", async ({ page, app }) => {
  await useScenario(page, app, "category-editor");
  await page.goto(app.webadmin("/categories/cat-1/edit"));
  await page.getByLabel("Category name").waitFor();
  await page.waitForFunction(
    () =>
      (document.querySelector('input[placeholder="e.g., Seating"]') as HTMLInputElement)?.value ===
      "Sofas",
  );
  await stabilize(page);
  await expect(page).toHaveScreenshot("category-edit.png", { fullPage: true });
});

test("category editor validation errors", async ({ page, app }) => {
  await useScenario(page, app, "category-editor");
  await page.goto(app.webadmin("/categories/new"));
  await page.getByText("Category Information").waitFor();
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByText("Category name is required").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("category-validation.png", { fullPage: true });
});
