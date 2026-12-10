import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("jobs list", async ({ page, app }) => {
  await useScenario(page, app, "jobs-full");
  await page.goto(app.webadmin("/jobs"));
  await page.getByText("Senior Furniture Designer").first().waitFor();
  // Tombol "Departments & Types" hanya ada di app baru (keputusan owner): disembunyikan.
  await page.addStyleTag({ content: "[data-testid=job-references-link]{display:none!important}" });
  await stabilize(page);
  await expect(page).toHaveScreenshot("jobs-list.png", { fullPage: true });
});

test("jobs empty", async ({ page, app }) => {
  await useScenario(page, app, "jobs-empty");
  await page.goto(app.webadmin("/jobs"));
  await page.getByText("Open Positions").first().waitFor();
  await page.addStyleTag({ content: "[data-testid=job-references-link]{display:none!important}" });
  await stabilize(page);
  await expect(page).toHaveScreenshot("jobs-empty.png", { fullPage: true });
});

test("job create form", async ({ page, app }) => {
  await useScenario(page, app, "jobs-full");
  await page.goto(app.webadmin("/jobs/new"));
  await page.getByText("Add Position").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("job-create.png", { fullPage: true });
});

test("job edit form", async ({ page, app }) => {
  await useScenario(page, app, "jobs-full");
  await page.goto(app.webadmin("/jobs/job-1/edit"));
  await page.getByLabel("Location").waitFor();
  await expect(page.getByLabel("Location")).toHaveValue("Bandung");
  await stabilize(page);
  await expect(page).toHaveScreenshot("job-edit.png", { fullPage: true });
});

test("applications list", async ({ page, app }) => {
  await useScenario(page, app, "jobs-full");
  await page.goto(app.webadmin("/applications"));
  await page.getByText("Rani Putri").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("applications-list.png", { fullPage: true });
});

test("applications empty", async ({ page, app }) => {
  await useScenario(page, app, "jobs-empty");
  await page.goto(app.webadmin("/applications"));
  await page.getByText("No applications yet").first().waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("applications-empty.png", { fullPage: true });
});
