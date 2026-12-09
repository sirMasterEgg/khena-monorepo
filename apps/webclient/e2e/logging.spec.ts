import { expect, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";
import { fillBuyer, fillShipping } from "./helpers/ui";

test("log aksi webclient dikirim tanpa tracking token dan telepon", async ({ page }) => {
  const batches: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/logs") && request.method() === "POST")
      batches.push(request.postData() ?? "");
  });

  const buyer = { name: "Dewi Log", ...uniqueIdentity("log") };
  await page.goto("/");
  await expect(page.getByTestId("product-card").first()).toBeVisible();
  // Navigasi lewat menu/klik (tanpa reload) supaya batch tidak hanya terkirim saat pagehide.
  await page.getByTestId("product-card").first().click();
  await page.getByRole("button", { name: "Tambah ke keranjang" }).click();
  await expect(page.getByText("Ditambahkan ke keranjang")).toBeVisible();
  await page.getByRole("link", { name: "Keranjang" }).click();
  // Batch dikirim tiap 5 detik; tunggu sebelum checkout karena redirect pembayaran memuat ulang halaman penuh.
  await expect.poll(() => batches.join(""), { timeout: 15_000 }).toContain("ui.add_to_cart.click");
  await page.getByRole("link", { name: "Lanjut ke checkout" }).click();
  await fillBuyer(page, buyer);
  await fillShipping(page);
  await expect(page.getByRole("button", { name: "Bayar sekarang" })).toBeEnabled({
    timeout: 15_000,
  });
  await page.getByRole("button", { name: "Bayar sekarang" }).click();
  await page.waitForURL(/\/checkout\/selesai/);
  const trackingToken = await page.evaluate(
    () => JSON.parse(localStorage.getItem("khena.orders.v1") ?? "[]")[0]?.trackingToken as string,
  );
  expect(trackingToken).toBeTruthy();

  await page.waitForTimeout(6_000); // beri kesempatan batch terakhir (halaman selesai) terkirim
  const all = batches.join("");
  expect(all).toContain("page.view");
  expect(all).toContain('"source":"webclient"');
  expect(all).not.toContain(trackingToken);
  expect(all).not.toContain(buyer.phone);
  expect(all).not.toContain(buyer.email);
});
