import { expect, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";
import { addToCart, fillCheckoutDetails, reviewOrder } from "./helpers/ui";

test("keranjang kosong, kode pos tidak valid, dan ongkir tidak tersedia", async ({ page }) => {
  await page.goto("/checkout");
  await expect(page.getByText("Your bag is empty")).toBeVisible();

  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Budi", ...uniqueIdentity("err") }, "123");
  await page.getByRole("button", { name: /Review Order/ }).click();
  await expect(page.getByText("Postal code must be 5 digits")).toBeVisible();

  // Kode pos 99999 selalu gagal di provider ongkir fake.
  await page.getByLabel("Postal Code").fill("99999");
  await reviewOrder(page);
  await expect(page.getByText("Unavailable")).toBeVisible();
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
            slug: "MEJA-001",
            productName: "Meja Beta",
            variantLabel: null,
            unitPrice: 2250000,
            imageUrl: null,
            quantity: 50,
            stock: 99,
          },
        ],
        updatedAt: new Date().toISOString(),
      }),
    );
  });
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Budi", ...uniqueIdentity("stok") });
  await reviewOrder(page);
  const pay = page.getByRole("button", { name: "Continue to Payment" });
  await expect(pay).toBeEnabled({ timeout: 15_000 });
  await pay.click();
  await expect(
    page.getByText(/Some items are no longer available in the requested quantity: Meja Beta/),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("khena.cart.v1") ?? "{}").lines.length,
    ),
  ).toBe(1);
});

test("telepon tidak valid ditolak di langkah Details", async ({ page }) => {
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Budi", ...uniqueIdentity("telp"), phone: "12ab" });
  await page.getByRole("button", { name: /Review Order/ }).click();
  await expect(page.getByText("Enter a valid phone number")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Review/ })).toBeHidden();
});

test("422 dari server tampil di field dan kembali ke langkah Details", async ({ page }) => {
  // Skema client sudah menyaring hampir semua input, jadi respons 422 backend ditiru di sini.
  await page.route("**/api/checkout", (route) =>
    route.fulfill({
      status: 422,
      json: {
        error: {
          code: "VALIDATION_ERROR",
          message: "validation failed",
          details: [{ path: "/phone", message: "Expected string to match pattern" }],
        },
      },
    }),
  );
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Budi", ...uniqueIdentity("srv") });
  await reviewOrder(page);
  const pay = page.getByRole("button", { name: "Continue to Payment" });
  await expect(pay).toBeEnabled({ timeout: 15_000 });
  await pay.click();
  await expect(page.getByText("Enter a valid phone number")).toBeVisible();
  await expect(page.getByLabel("Phone (WhatsApp)")).toBeVisible();
});

test("error email hilang begitu diperbaiki, tanpa submit ulang", async ({ page }) => {
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Budi", ...uniqueIdentity("basi"), email: "budi@" });
  await page.getByRole("button", { name: /Review Order/ }).click();
  const error = page.getByText("Enter a valid email address");
  await expect(error).toBeVisible();

  await page.getByLabel("Email", { exact: true }).fill("budi@example.com");
  await expect(error).toBeHidden();
  await expect(page.getByRole("heading", { name: /Review/ })).toBeHidden();
});

test("enter di langkah Details hanya membuka Review, tidak membuat order", async ({ page }) => {
  let sent = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && /\/api\/checkout$/.test(request.url())) sent += 1;
  });
  await addToCart(page, "KURSI-001", 1);
  await page.goto("/checkout");
  await fillCheckoutDetails(page, { name: "Budi", ...uniqueIdentity("enter") });

  await page.getByLabel("Full Name").press("Enter");
  const pay = page.getByRole("button", { name: "Continue to Payment" });
  await expect(pay).toBeEnabled({ timeout: 15_000 });

  // Kasus yang dulu membuat order: kembali ke Details saat tombol bayar sudah aktif, lalu Enter.
  await page.getByRole("button", { name: /Back to details/ }).click();
  await page.getByLabel("Full Name").press("Enter");
  await expect(pay).toBeVisible();
  expect(sent).toBe(0);
});
