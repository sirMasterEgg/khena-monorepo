import { stabilize, useScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

test("media root empty", async ({ page, app }) => {
  await useScenario(page, app, "media-empty");
  await page.goto(app.webadmin("/media"));
  await page.getByText("No files").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("media-empty.png", { fullPage: true });
});

test("media folder with files", async ({ page, app }) => {
  await useScenario(page, app, "media-folder");
  await page.goto(app.webadmin("/media?path=%2Fproduk"));
  await page.getByText("Files (3)").waitFor();
  await page.getByRole("img", { name: "Sofa tampak depan" }).waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("media-folder.png", { fullPage: true });
});

test("media file detail modal", async ({ page, app }) => {
  await useScenario(page, app, "media-folder");
  await page.goto(app.webadmin("/media?path=%2Fproduk"));
  await page.getByText("Files (3)").waitFor();
  await page.getByText("sofa-front.png").first().click();
  await page.getByRole("dialog").getByText("File name").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("media-detail.png", { fullPage: true });
});

test("media new folder modal", async ({ page, app }) => {
  await useScenario(page, app, "media-folder");
  await page.goto(app.webadmin("/media?path=%2Fproduk"));
  await page.getByText("Files (3)").waitFor();
  await page.getByRole("button", { name: "New folder" }).click();
  await page.getByRole("dialog").getByText("Create a new folder").waitFor();
  await stabilize(page);
  await expect(page).toHaveScreenshot("media-new-folder.png", { fullPage: true });
});
