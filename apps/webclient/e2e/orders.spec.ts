import { expect, type Page, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";
import { signUp } from "./helpers/ui";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;

/** Membuat order lewat API checkout (UI checkout baru ada di tahap 5). Mengembalikan invoice dan token. */
async function placeOrder(
  page: Page,
  buyer: { name: string; email: string; phone: string },
): Promise<{ invoiceNumber: string; trackingToken: string }> {
  const response = await page.context().request.post(`${API}/checkout`, {
    headers: { "X-Captcha-Response": "XXXX.DUMMY.TOKEN.XXXX" },
    data: {
      ...buyer,
      address: "Jl. Mawar No. 1",
      city: "Bandung",
      province: "Jawa Barat",
      postalCode: "40115",
      items: [{ sku: "KURSI-001-BLK", quantity: 1 }],
    },
  });
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as {
    data: { invoiceNumber: string; trackingToken: string };
  };
  return body.data;
}

test("order guest dilacak lewat tautan dengan token, tanpa alamat", async ({ page }) => {
  const buyer = { name: "Guest Pelacak", ...uniqueIdentity("guest") };
  const order = await placeOrder(page, buyer);

  await page.goto(`/account/orders/${order.invoiceNumber}?token=${order.trackingToken}`);
  await expect(page.getByRole("heading", { level: 1, name: order.invoiceNumber })).toBeVisible();
  await expect(page.getByTestId("order-status")).toHaveText("Pending");
  await expect(page.getByText("Kursi Gamma")).toBeVisible();
  await expect(page.getByTestId("shipping-address")).toHaveCount(0);
});

test("tanpa token dan bukan bookmark perangkat: order tidak ditemukan", async ({ page }) => {
  const order = await placeOrder(page, { name: "Orang Lain", ...uniqueIdentity("lain") });
  await page.goto(`/account/orders/${order.invoiceNumber}`);
  await expect(page.getByRole("heading", { name: "Order not found" })).toBeVisible();
});

test("user login melihat order di tab Orders dan alamat di detail", async ({ page }) => {
  const user = { name: "Dewi Order", password: "abcd1234", ...uniqueIdentity("dewi") };
  await signUp(page, user);
  const order = await placeOrder(page, user);

  await page.goto("/account?tab=orders");
  const row = page
    .getByTestId("my-orders")
    .getByRole("link", { name: new RegExp(order.invoiceNumber) });
  await expect(row).toBeVisible();
  await row.click();

  await expect(page).toHaveURL(new RegExp(`/account/orders/${order.invoiceNumber}$`));
  await expect(page.getByTestId("shipping-address")).toContainText("Jl. Mawar No. 1");
});

test("URL lama /pesanan/:invoice dialihkan ke /account/orders/:invoice", async ({ request }) => {
  const response = await request.get("/pesanan/INV-1?token=abc", { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers().location).toContain("/account/orders/INV-1");
});
