import { expect, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";
import { fillCheckoutDetails, reviewOrder } from "./helpers/ui";

test("log aksi webclient dikirim tanpa tracking token, telepon, dan email", async ({ page }) => {
  const batches: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/logs") && request.method() === "POST")
      batches.push(request.postData() ?? "");
  });

  const buyer = { name: "Dewi Log", ...uniqueIdentity("log") };
  await page.goto("/shop");
  // Navigasi lewat klik (tanpa reload) supaya batch tidak hanya terkirim saat pagehide.
  await page.getByRole("link", { name: /Kursi Gamma/ }).click();
  await page.getByRole("button", { name: "Add to Cart" }).click();
  await expect(page.getByText(/added to bag/)).toBeVisible();
  // Batch dikirim tiap 5 detik; tunggu sebelum checkout karena redirect pembayaran memuat ulang halaman.
  await expect.poll(() => batches.join(""), { timeout: 15_000 }).toContain("page.view");

  await page.goto("/checkout");
  await fillCheckoutDetails(page, buyer);
  await reviewOrder(page);
  const pay = page.getByRole("button", { name: "Continue to Payment" });
  await expect(pay).toBeEnabled({ timeout: 15_000 });
  await pay.click();
  await page.waitForURL(/\/checkout\/finish/);
  const trackingToken = await page.evaluate(
    () => JSON.parse(localStorage.getItem("khena.orders.v1") ?? "[]")[0]?.trackingToken as string,
  );
  expect(trackingToken).toBeTruthy();

  await page.waitForTimeout(6_000); // beri kesempatan batch terakhir (halaman finish) terkirim
  const all = batches.join("");
  expect(all).toContain("page.view");
  expect(all).toContain('"source":"webclient"');
  expect(all).not.toContain(trackingToken);
  expect(all).not.toContain(buyer.phone);
  expect(all).not.toContain(buyer.email);
});
