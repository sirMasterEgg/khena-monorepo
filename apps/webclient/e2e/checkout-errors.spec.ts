import { expect, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";
import { addToCart, fillBuyer, fillShipping } from "./helpers/ui";

test("kode pos tidak valid dan ongkir tidak tersedia", async ({ page }) => {
  await addToCart(page, "kursi-gamma", 1);
  await page.goto("/checkout");
  await fillBuyer(page, { name: "Budi", ...uniqueIdentity("err") });
  await fillShipping(page, "123");
  await expect(page.getByText("Kode pos harus 5 digit")).toBeVisible();

  await page.getByLabel("Kode pos").fill("99999");
  await expect(page.getByText("Ongkir ke kode pos ini tidak tersedia.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Bayar sekarang" })).toBeDisabled();
});

test("jumlah melebihi stok: pesan stok dan keranjang tidak dikosongkan", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("khena.cart.v1")) return;
    localStorage.setItem(
      "khena.cart.v1",
      JSON.stringify({
        lines: [
          {
            sku: "MEJA-001-OAK",
            slug: "meja-beta",
            productName: "Meja Beta",
            variantLabel: null,
            unitPrice: 2250000,
            imageUrl: null,
            quantity: 50,
          },
        ],
        updatedAt: new Date().toISOString(),
      }),
    );
  });
  await page.goto("/checkout");
  await fillBuyer(page, { name: "Budi", ...uniqueIdentity("stok") });
  await fillShipping(page);
  await expect(page.getByTestId("shipping-line")).toContainText(/Rp|Ongkir/);
  const pay = page.getByRole("button", { name: "Bayar sekarang" });
  await expect(pay).toBeEnabled({ timeout: 15_000 });
  await pay.click();
  await expect(page.getByText(/Stok tidak mencukupi untuk/)).toBeVisible();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("khena.cart.v1") ?? "{}").lines.length,
    ),
  ).toBe(1);
});
