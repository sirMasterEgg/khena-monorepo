import { expect, test } from "@playwright/test";
import { payOrderViaWebhook, uniqueIdentity } from "./helpers/api";
import { addToCart, fillCheckoutDetails, reviewOrder } from "./helpers/ui";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;

test("checkout tamu: bayar, halaman finish, bookmark order, detail dengan token tanpa login", async ({
  page,
  request,
}) => {
  const buyer = { name: "Budi Tamu", ...uniqueIdentity("tamu") };
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, buyer);
  await reviewOrder(page);
  // Ongkir dari provider fake muncul di ringkasan sebelum tombol bayar aktif.
  const pay = page.getByRole("button", { name: "Continue to Payment" });
  await expect(pay).toBeEnabled({ timeout: 15_000 });
  await pay.click();

  // Provider pembayaran fake mengalihkan langsung ke halaman finish (tanpa query transaction_status).
  await page.waitForURL(/\/checkout\/finish\?order_id=/);
  const invoice = new URL(page.url()).searchParams.get("order_id") ?? "";
  expect(invoice).toMatch(/^WEB-/);
  await expect(page.getByText("Order Received")).toBeVisible();
  await expect(page.getByText(`Order number: ${invoice}`)).toBeVisible();

  // Keranjang dikosongkan dan bookmark order tersimpan di perangkat.
  const stored = await page.evaluate(() => ({
    cartLines: JSON.parse(localStorage.getItem("khena.cart.v1") ?? "{}").lines?.length ?? 0,
    bookmarks: JSON.parse(localStorage.getItem("khena.orders.v1") ?? "[]") as {
      invoiceNumber: string;
      trackingToken: string;
    }[],
  }));
  expect(stored.cartLines).toBe(0);
  const bookmark = stored.bookmarks.find((b) => b.invoiceNumber === invoice);
  expect(bookmark?.trackingToken).toBeTruthy();

  // Tautan "lihat order" tampil karena ada bookmark, dan detailnya terbuka tanpa login.
  await page.getByRole("link", { name: "VIEW YOUR ORDER" }).click();
  await expect(page.getByTestId("order-status")).toHaveText("Pending");

  // Webhook settlement mengubah status pembayaran; pelacakan guest lewat tautan token.
  const track = await request.get(
    `${API}/orders/track/${invoice}?token=${bookmark?.trackingToken}`,
  );
  const total = ((await track.json()) as { data: { total: number } }).data.total;
  await payOrderViaWebhook(request, invoice, total);
  await page.goto(`/account/orders/${invoice}?token=${bookmark?.trackingToken}`);
  await expect(page.getByTestId("payment-status")).toHaveText("Paid");
  await expect(page.getByTestId("shipping-address")).toHaveCount(0);
});

test("halaman finish membaca status Midtrans dari query", async ({ page }) => {
  await page.goto("/checkout/finish?order_id=WEB-X&transaction_status=settlement");
  await expect(page.getByText("Thank You")).toBeVisible();
  await page.goto("/checkout/finish?order_id=WEB-X&transaction_status=pending");
  await expect(page.getByText("Complete Your Payment")).toBeVisible();
  await page.goto("/checkout/finish?order_id=WEB-X&transaction_status=expire");
  await expect(page.getByText("Payment Not Completed")).toBeVisible();
});

test("URL lama /checkout/selesai dialihkan ke /checkout/finish", async ({ request }) => {
  const response = await request.get("/checkout/selesai?order_id=WEB-X", { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers().location).toContain("/checkout/finish?order_id=WEB-X");
});
