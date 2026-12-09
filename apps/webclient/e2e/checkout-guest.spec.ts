import { expect, test } from "@playwright/test";
import { payOrderViaWebhook, uniqueIdentity } from "./helpers/api";
import { addToCart, fillBuyer, fillShipping } from "./helpers/ui";

test("checkout tamu: bayar, webhook settlement, keranjang kosong, pesanan tercatat", async ({
  page,
  request,
}) => {
  const buyer = { name: "Budi Tamu", ...uniqueIdentity("tamu") };
  await addToCart(page, "kursi-gamma", 1);
  await page.goto("/checkout");
  await fillBuyer(page, buyer);
  await fillShipping(page);
  await expect(page.getByTestId("shipping-line")).toContainText("Rp");
  await page.getByRole("button", { name: "Bayar sekarang" }).click();

  await page.waitForURL(/\/checkout\/selesai\?order_id=/);
  const invoice = new URL(page.url()).searchParams.get("order_id") ?? "";
  expect(invoice).toMatch(/^WEB-/);
  await expect(page.getByTestId("payment-headline")).toHaveText("Menunggu pembayaran");

  const total = await page.evaluate(async (inv) => {
    const token = JSON.parse(localStorage.getItem("khena.orders.v1") ?? "[]").find(
      (b: { invoiceNumber: string }) => b.invoiceNumber === inv,
    )?.trackingToken;
    const response = await fetch(`http://localhost:5100/api/orders/track/${inv}?token=${token}`);
    return (await response.json()).data.total as number;
  }, invoice);
  await payOrderViaWebhook(request, invoice, total);
  await expect(page.getByTestId("payment-headline")).toHaveText("Pembayaran berhasil", {
    timeout: 20_000,
  });

  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("khena.cart.v1") ?? "{}").lines.length,
    ),
  ).toBe(0);
  await page.goto("/pesanan");
  await expect(page.getByTestId("device-orders")).toContainText(invoice);
});
