import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { adminPost } from "./helpers/admin";
import { payOrderViaWebhook, uniqueIdentity } from "./helpers/api";
import { addToCart, fillCheckoutDetails, reviewOrder } from "./helpers/ui";

// PROMO10 (10% semua produk) berasal dari seed --sample backend.

/** Diskon 10% berkode unik untuk satu sasaran, dibuat lewat admin API. */
async function createTargetedDiscount(
  request: APIRequestContext,
  prefix: string,
  appliesToType: "vip_customer" | "newsletter_subscribers",
) {
  const code = `${prefix}${Date.now()}`;
  await adminPost(request, "/admin/discounts", {
    code,
    discountType: "percentage",
    discountValue: 10,
    appliesToType,
    startDate: "2020-01-01T00:00:00.000Z",
    endDate: "2099-12-31T00:00:00.000Z",
    status: "active",
  });
  return code;
}

async function subscribeNewsletter(request: APIRequestContext, email: string) {
  const api = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;
  const response = await request.post(`${api}/newsletter/subscribe`, {
    headers: { "X-Captcha-Response": "XXXX.DUMMY.TOKEN.XXXX" },
    data: { email },
  });
  expect(response.ok()).toBe(true);
}

async function applyPromo(page: Page, code: string) {
  await page.getByLabel("Promo Code").fill(code);
  await page.getByRole("button", { name: "Apply" }).click();
}

const NOT_APPLICABLE = "This promo code can't be applied to the items in your bag.";
const totalRow = (page: Page) => page.getByText("Total", { exact: true }).locator("..");

test("promo persentase: potongan tampil di ringkasan dan dipakai saat checkout", async ({
  page,
}) => {
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Promo Tamu", ...uniqueIdentity("promo") });
  await reviewOrder(page);

  await page.getByLabel("Promo Code").fill("promo10");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("Promo (PROMO10)")).toBeVisible();

  const pay = page.getByRole("button", { name: "Continue to Payment" });
  await expect(pay).toBeEnabled({ timeout: 15_000 });
  await pay.click();
  await page.waitForURL(/\/checkout\/finish\?order_id=/);
  const invoice = new URL(page.url()).searchParams.get("order_id") ?? "";

  // Order tercatat dengan potongan promo (detail lewat bookmark perangkat ini).
  await page.getByRole("link", { name: "VIEW YOUR ORDER" }).click();
  await expect(page.getByRole("heading", { level: 1, name: invoice })).toBeVisible();
  await expect(page.getByText("Discount")).toBeVisible();
});

test("kode promo tidak dikenal menampilkan pesan dan tidak mengubah total", async ({ page }) => {
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Promo Salah", ...uniqueIdentity("nopromo") });
  await reviewOrder(page);

  await page.getByLabel("Promo Code").fill("TIDAKADA");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("This promo code doesn't exist.")).toBeVisible();
  await expect(page.getByText("Promo (")).toHaveCount(0);

  // Mengosongkan field membuang pesan yang sudah basi.
  await page.getByLabel("Promo Code").fill("");
  await expect(page.getByText("This promo code doesn't exist.")).toBeHidden();
});

test("mengubah isi keranjang membatalkan promo yang sudah diterapkan", async ({ page }) => {
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Promo Ubah", ...uniqueIdentity("ubah") });
  await reviewOrder(page);
  await page.getByLabel("Promo Code").fill("PROMO10");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("Promo (PROMO10)")).toBeVisible();

  await page.getByRole("button", { name: /^Bag/ }).click();
  await page.getByRole("button", { name: /Increase quantity of Kursi Gamma/ }).click();
  await expect(page.getByText("Your bag changed — please apply the code again.")).toBeVisible();
});

test("promo gratis ongkir: ongkir gratis, total sama dengan subtotal, order terbayar", async ({
  page,
  request,
}) => {
  const code = `ONGKIR${Date.now()}`;
  await adminPost(request, "/admin/discounts", {
    code,
    discountType: "free_shipping",
    discountValue: 0,
    appliesToType: "all_products",
    startDate: "2020-01-01T00:00:00.000Z",
    endDate: "2099-12-31T00:00:00.000Z",
    status: "active",
  });

  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Gratis Ongkir", ...uniqueIdentity("ongkir") });
  await reviewOrder(page);
  await page.getByLabel("Promo Code").fill(code);
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("Free shipping (promo)")).toBeVisible();
  // Kursi Gamma Rp 750.000: total tidak memuat ongkir.
  await expect(page.getByText("Total", { exact: true }).locator("..")).toContainText("IDR 750.000");

  const pay = page.getByRole("button", { name: "Continue to Payment" });
  await expect(pay).toBeEnabled({ timeout: 15_000 });
  await pay.click();
  await page.waitForURL(/\/checkout\/finish\?order_id=/);
  const invoice = new URL(page.url()).searchParams.get("order_id") ?? "";

  // Webhook menolak nominal yang berbeda dari total order, jadi ini sekaligus membuktikan total.
  await payOrderViaWebhook(request, invoice, 750_000);
  await page.getByRole("link", { name: "VIEW YOUR ORDER" }).click();
  await expect(page.getByRole("heading", { level: 1, name: invoice })).toBeVisible();
  await expect(page.getByTestId("payment-status")).toHaveText("Paid");
  await expect(page.getByText("Discount", { exact: true })).toBeVisible();
  await expect(page.getByText("Total", { exact: true }).locator("..")).toContainText("IDR 750.000");
});

test("promo newsletter: berlaku untuk email subscriber dan tercatat di order", async ({
  page,
  request,
}) => {
  const code = await createTargetedDiscount(request, "NEWS", "newsletter_subscribers");
  const buyer = uniqueIdentity("langganan");
  await subscribeNewsletter(request, buyer.email);

  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  // Huruf besar di form tetap cocok dengan email subscriber.
  await fillCheckoutDetails(page, {
    name: "Promo Langganan",
    ...buyer,
    email: buyer.email.toUpperCase(),
  });
  await reviewOrder(page);
  await applyPromo(page, code);
  await expect(page.getByText(`Promo (${code})`)).toBeVisible();

  const pay = page.getByRole("button", { name: "Continue to Payment" });
  await expect(pay).toBeEnabled({ timeout: 15_000 });
  await pay.click();
  await page.waitForURL(/\/checkout\/finish\?order_id=/);
  const invoice = new URL(page.url()).searchParams.get("order_id") ?? "";
  await page.getByRole("link", { name: "VIEW YOUR ORDER" }).click();
  await expect(page.getByRole("heading", { level: 1, name: invoice })).toBeVisible();
  await expect(page.getByText("Discount", { exact: true })).toBeVisible();
});

test("promo newsletter: email lain ditolak, dan ganti email melepas promo", async ({
  page,
  request,
}) => {
  const code = await createTargetedDiscount(request, "NEWSX", "newsletter_subscribers");
  const subscriber = uniqueIdentity("terdaftar");
  await subscribeNewsletter(request, subscriber.email);

  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Bukan Langganan", ...uniqueIdentity("asing") });
  await reviewOrder(page);
  const totalBefore = await totalRow(page).innerText();
  await applyPromo(page, code);
  await expect(page.getByText(NOT_APPLICABLE)).toBeVisible();
  await expect(page.getByText("Promo (")).toHaveCount(0);
  await expect(totalRow(page)).toHaveText(totalBefore, { useInnerText: true });

  // Dengan email subscriber promo berlaku; menggantinya lagi melepas promo.
  const email = page.getByLabel("Email", { exact: true });
  await page.getByRole("button", { name: /Back to details/ }).click();
  await email.fill(subscriber.email);
  await reviewOrder(page);
  await applyPromo(page, code);
  await expect(page.getByText(`Promo (${code})`)).toBeVisible();

  await page.getByRole("button", { name: /Back to details/ }).click();
  await email.fill(uniqueIdentity("ganti").email);
  await expect(page.getByText("Your email changed — please apply the code again.")).toBeVisible();
  await reviewOrder(page);
  await expect(page.getByText("Promo (")).toHaveCount(0);
  await expect(totalRow(page)).toHaveText(totalBefore, { useInnerText: true });
});

test("promo VIP ditolak untuk pembeli guest", async ({ page, request }) => {
  const code = await createTargetedDiscount(request, "VIP", "vip_customer");
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Tamu VIP", ...uniqueIdentity("vip") });
  await reviewOrder(page);
  const totalBefore = await totalRow(page).innerText();
  await applyPromo(page, code);
  await expect(page.getByText(NOT_APPLICABLE)).toBeVisible();
  await expect(page.getByText("Promo (")).toHaveCount(0);
  await expect(totalRow(page)).toHaveText(totalBefore, { useInnerText: true });
});
