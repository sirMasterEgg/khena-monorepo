import type { Page } from "@playwright/test";
import { stabilize, useClientScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";
import { seedCart } from "../../helpers/webclient-cart";

async function fillDetails(page: Page) {
  await page.getByLabel("Full Name").fill("Dewi Lestari");
  await page.getByLabel("Phone (WhatsApp)").fill("081234567890");
  await page.getByLabel("Email", { exact: true }).fill("dewi@example.com");
  await page.getByLabel("Street Address").fill("Jl. Mawar No. 1");
  await page.getByLabel("City").fill("Bandung");
  await page.getByLabel("Province").fill("Jawa Barat");
  await page.getByLabel("Postal Code").fill("40115");
}

async function toReview(page: Page) {
  // Isi keranjang hanya muncul setelah halaman ter-hydrate. Mengetik sebelum itu (dev server yang
  // baru start) membuat isian pertama tertimpa nilai awal form.
  await expect(page.getByText("Qty 2")).toBeVisible();
  await fillDetails(page);
  await page.getByRole("button", { name: /Review Order/ }).click();
  await expect(page.getByRole("heading", { name: /Review/ })).toBeVisible();
}

test("checkout with an empty bag", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shell");
  await page.goto(app.webclient("/checkout"));
  await expect(page.getByText("Your bag is empty")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("checkout-empty.png", { fullPage: true });
});

test("checkout details step", async ({ page, app, parityTarget }) => {
  await useClientScenario(page, app, "wc-checkout");
  await seedCart(page, parityTarget);
  await page.goto(app.webclient("/checkout"));
  await expect(page.getByLabel("Full Name")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("checkout-details.png", { fullPage: true });
});

test("checkout details validation errors", async ({ page, app, parityTarget }) => {
  await useClientScenario(page, app, "wc-checkout");
  await seedCart(page, parityTarget);
  await page.goto(app.webclient("/checkout"));
  // Sama seperti toReview: klik sebelum hydrate hanya mengirim form secara native tanpa validasi.
  await expect(page.getByText("Qty 2")).toBeVisible();
  await page.getByRole("button", { name: /Review Order/ }).click();
  await expect(page.getByText("Full name is required")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("checkout-validation.png", { fullPage: true });
});

test("checkout review step with shipping", async ({ page, app, parityTarget }) => {
  await useClientScenario(page, app, "wc-checkout");
  await seedCart(page, parityTarget);
  await page.goto(app.webclient("/checkout"));
  await toReview(page);
  await expect(page.getByRole("button", { name: "Continue to Payment" })).toBeEnabled();
  await stabilize(page);
  await expect(page).toHaveScreenshot("checkout-review.png", { fullPage: true });
});

test("checkout review with a valid promo", async ({ page, app, parityTarget }) => {
  await useClientScenario(page, app, "wc-checkout-promo-ok");
  await seedCart(page, parityTarget);
  await page.goto(app.webclient("/checkout"));
  await toReview(page);
  await page.getByLabel("Promo Code").fill("HEMAT10");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("applied")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("checkout-promo-ok.png", { fullPage: true });
});

test("checkout with an invalid promo", async ({ page, app, parityTarget }) => {
  await useClientScenario(page, app, "wc-checkout-promo-invalid");
  await seedCart(page, parityTarget);
  await page.goto(app.webclient("/checkout"));
  await toReview(page);
  await page.getByLabel("Promo Code").fill("NOPE");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("This promo code doesn't exist.")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("checkout-promo-invalid.png", { fullPage: true });
});

test("checkout when shipping cannot be calculated", async ({ page, app, parityTarget }) => {
  await useClientScenario(page, app, "wc-checkout-shipping-fails");
  await seedCart(page, parityTarget);
  await page.goto(app.webclient("/checkout"));
  await toReview(page);
  await expect(page.getByText("Unavailable")).toBeVisible();
  await stabilize(page);
  await expect(page).toHaveScreenshot("checkout-shipping-fails.png", { fullPage: true });
});

for (const [name, query] of [
  ["paid", "order_id=INV-2026-0001&transaction_status=settlement"],
  ["pending", "order_id=INV-2026-0001&transaction_status=pending"],
  ["cancelled", "order_id=INV-2026-0001&transaction_status=expire"],
  ["unknown", "order_id=INV-2026-0001"],
] as const) {
  test(`checkout finish ${name}`, async ({ page, app }) => {
    await useClientScenario(page, app, "wc-shell");
    await page.goto(app.webclient(`/checkout/finish?${query}`));
    await expect(page.getByText("Order number: INV-2026-0001")).toBeVisible();
    await stabilize(page);
    await expect(page).toHaveScreenshot(`checkout-finish-${name}.png`, { fullPage: true });
  });
}
