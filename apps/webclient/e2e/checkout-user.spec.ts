import { expect, test } from "@playwright/test";
import { payOrderViaWebhook, uniqueIdentity } from "./helpers/api";
import { addToCart, fillShipping, signUp } from "./helpers/ui";

test("user login: data pembeli terisi otomatis, pesanan muncul di akun dengan alamat", async ({
  page,
  request,
}) => {
  const user = { name: "Citra User", password: "abcd1234", ...uniqueIdentity("citra") };
  await signUp(page, user);
  await addToCart(page, "kursi-gamma", 1);

  await page.goto("/checkout");
  await expect(page.getByLabel("Nama", { exact: true })).toHaveValue(user.name);
  await expect(page.getByLabel("Email")).toHaveValue(user.email);
  await expect(page.getByLabel("Telepon")).toHaveValue(user.phone);
  await fillShipping(page);
  await page.getByRole("button", { name: "Bayar sekarang" }).click();

  await page.waitForURL(/\/checkout\/selesai\?order_id=/);
  const invoice = new URL(page.url()).searchParams.get("order_id") ?? "";
  const total = await page.evaluate(async (inv) => {
    const response = await fetch(`http://localhost:5100/api/me/orders/${inv}`, {
      credentials: "include",
    });
    return (await response.json()).data.total as number;
  }, invoice);
  await payOrderViaWebhook(request, invoice, total);
  await expect(page.getByTestId("payment-headline")).toHaveText("Pembayaran berhasil", {
    timeout: 20_000,
  });

  await page.goto("/pesanan");
  await expect(page.getByTestId("my-orders")).toContainText(invoice);
  await page.getByTestId("my-orders").getByRole("link", { name: invoice }).click();
  await expect(page.getByTestId("shipping-address")).toContainText("Jl. Mawar No. 1");
});
