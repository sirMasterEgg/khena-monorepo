import { type Browser, expect, type Page, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";
import { mailsTo, waitForMail } from "./helpers/mail";
import { addToCart, fillCheckoutDetails, reviewOrder, signUp } from "./helpers/ui";

const APP_URL = `http://localhost:${process.env.E2E_APP_PORT ?? "3100"}`;
const TRACK_LINK = /https?:\/\/\S+\/account\/orders\/\S+\?token=\S+/;

/** Checkout lewat UI sampai halaman finish; mengembalikan nomor invoice. */
async function checkout(page: Page, buyer: { name: string; email: string; phone: string }) {
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, buyer);
  await reviewOrder(page);
  const pay = page.getByRole("button", { name: "Continue to Payment" });
  await expect(pay).toBeEnabled({ timeout: 15_000 });
  await pay.click();
  await page.waitForURL(/\/checkout\/finish\?order_id=/);
  return new URL(page.url()).searchParams.get("order_id") ?? "";
}

/** Menunggu email konfirmasi order dan mengambil tautan lacaknya. */
async function trackLinkFor(email: string, invoice: string): Promise<string> {
  const mail = await waitForMail(email, (m) => m.subject === `Your Khena order ${invoice}`);
  const link = TRACK_LINK.exec(mail.text)?.[0] ?? "";
  expect(link.startsWith(`${APP_URL}/account/orders/${invoice}?token=`)).toBe(true);
  return link;
}

/**
 * Membuka tautan di perangkat "lain": context baru tanpa cookie dan tanpa localStorage, jadi halaman
 * hanya bisa terbuka karena token di tautan.
 */
async function expectOrderOnAnotherDevice(browser: Browser, link: string, invoice: string) {
  const context = await browser.newContext();
  const device = await context.newPage();
  await device.goto(link);
  await expect(device.getByRole("heading", { level: 1, name: invoice })).toBeVisible();
  await expect(device.getByTestId("order-status")).toHaveText("Pending");
  await expect(device.getByText("Kursi Gamma")).toBeVisible();
  await expect(device.getByTestId("shipping-address")).toHaveCount(0);
  expect(await device.evaluate(() => localStorage.getItem("khena.orders.v1"))).toBeNull();
  await context.close();
}

test("checkout tamu: tautan lacak di email membuka order dari perangkat lain", async ({
  page,
  browser,
}) => {
  const buyer = { name: "Eka Email", ...uniqueIdentity("eka") };
  const invoice = await checkout(page, buyer);
  const link = await trackLinkFor(buyer.email, invoice);
  await expectOrderOnAnotherDevice(browser, link, invoice);

  // Satu karakter token diubah: sama seperti order yang tidak ada.
  const tampered = `${link.slice(0, -1)}${link.endsWith("A") ? "B" : "A"}`;
  const context = await browser.newContext();
  const device = await context.newPage();
  await device.goto(tampered);
  await expect(device.getByRole("heading", { name: "Order not found" })).toBeVisible();
  await context.close();
});

test("checkout user login: satu email berisi tautan lacak yang terbuka tanpa login", async ({
  page,
  browser,
}) => {
  const user = { name: "Fajar Email", password: "abcd1234", ...uniqueIdentity("fajar") };
  await signUp(page, user);
  const invoice = await checkout(page, user);
  const link = await trackLinkFor(user.email, invoice);
  expect(mailsTo(user.email)).toHaveLength(1);
  await expectOrderOnAnotherDevice(browser, link, invoice);
});
