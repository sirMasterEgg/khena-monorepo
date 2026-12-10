import { expect, test } from "@playwright/test";
import { loginAsOwner, OWNER } from "./helpers/auth";

test("log aksi frontend dikirim ke backend tanpa data sensitif", async ({ page }) => {
  const batches: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/logs") && request.method() === "POST")
      batches.push(request.postData() ?? "");
  });

  await loginAsOwner(page);
  // Navigasi lewat menu (tanpa reload) supaya batch tidak terkirim saat pagehide, yang tidak terlihat Playwright.
  await page.locator("nav").getByText("Categories", { exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Categories", exact: true })).toBeVisible();
  await page.locator("nav").getByText("Color", { exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Color", exact: true })).toBeVisible();

  // Batch dikirim tiap 5 detik / saat halaman disembunyikan.
  await expect.poll(() => batches.join(""), { timeout: 15_000 }).toContain("page.view");
  const all = batches.join("");
  expect(all).toContain("auth.sign_in.success");
  expect(all).toContain('"source":"webadmin"');
  expect(all).not.toContain(OWNER.password);
  expect(all).not.toContain("password");
});
