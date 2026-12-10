import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("purchasing purchase orders tab", async ({ page, app }) => {
  await useScenario(page, app, "purchasing-full");
  await page.goto(app.webadmin("/purchasing"));
  await page.getByText("PO-202611-0003").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("purchasing-orders.png", { fullPage: true });
});

test("purchasing purchase orders empty", async ({ page, app }) => {
  await useScenario(page, app, "purchasing-empty");
  await page.goto(app.webadmin("/purchasing"));
  await page.getByText("No purchase orders yet").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("purchasing-orders-empty.png", { fullPage: true });
});

test("purchasing suppliers tab", async ({ page, app }) => {
  await useScenario(page, app, "purchasing-full");
  await page.goto(app.webadmin("/purchasing/suppliers"));
  await page.getByText("Bali Rattan Works").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("purchasing-suppliers.png", { fullPage: true });
});

test("purchasing suppliers empty", async ({ page, app }) => {
  await useScenario(page, app, "purchasing-empty");
  await page.goto(app.webadmin("/purchasing/suppliers"));
  await page.getByText("No suppliers yet").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("purchasing-suppliers-empty.png", { fullPage: true });
});

test("supplier add modal", async ({ page, app }) => {
  await useScenario(page, app, "purchasing-full");
  await page.goto(app.webadmin("/purchasing/suppliers"));
  await page.getByRole("button", { name: "Add supplier" }).first().click();
  await page.getByRole("dialog").getByText("Add supplier").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("supplier-add-modal.png", { fullPage: true });
});

test("supplier edit modal", async ({ page, app }) => {
  await useScenario(page, app, "purchasing-full");
  await page.goto(app.webadmin("/purchasing/suppliers"));
  await page.getByText("Jati Makmur Furniture").first().click();
  await page.getByRole("dialog").getByLabel("Supplier name").waitFor();
  await page.waitForFunction(
    () =>
      (document.querySelector('[role="dialog"] input') as HTMLInputElement | null)?.value !== "",
  );
  await stabilize(page);
  await expect(page).toHaveScreenshot("supplier-edit-modal.png", { fullPage: true });
});

test("purchase order create modal", async ({ page, app }) => {
  await useScenario(page, app, "purchasing-full");
  await page.goto(app.webadmin("/purchasing"));
  await page.getByRole("button", { name: "New purchase order" }).first().click();
  await page.getByRole("dialog").getByText("New purchase order").waitFor();
  // Tanggal order default = hari ini (jam dibekukan lewat page.clock).
  await stabilize(page);
  await expect(page).toHaveScreenshot("po-create-modal.png", { fullPage: true });
});

test("purchase order edit modal (draft with items)", async ({ page, app }) => {
  await useScenario(page, app, "purchasing-full");
  await page.goto(app.webadmin("/purchasing"));
  await page.getByText("PO-202611-0002").click();
  await page.getByRole("dialog").getByText("Nordic Chair").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("po-edit-modal.png", { fullPage: true });
});
