import type { Page } from "@playwright/test";
import type { ParityTarget } from "../../helpers/apps";
import { stabilize, useClientScenario } from "../../helpers/stabilize";
import { expect, test } from "../../helpers/test";

const IMAGE = "http://localhost:9000/assets/sofa-1.png";

/**
 * Isi keranjang sebelum halaman dimuat. Kedua app menyimpan keranjang di localStorage tapi dengan
 * kunci dan bentuk berbeda (lama `khena.cart.v2` array item, baru `khena.cart.v1` objek garis).
 */
async function seedCart(page: Page, target: ParityTarget): Promise<void> {
  const base = {
    name: "Alpha Sofa",
    image: IMAGE,
    colorName: "Black",
    colorHex: "#1C1C1C",
    price: 4500000,
    priceAfterDiscount: 4050000,
    stock: 7,
  };
  const entry =
    target === "old"
      ? [
          { ...base, productSku: "SOFA-001", variantSku: "SOFA-001-BLK", qty: 2 },
          {
            ...base,
            name: "Gamma Lounge Chair",
            colorName: "White",
            colorHex: "#F2F0EB",
            price: 750000,
            priceAfterDiscount: 750000,
            productSku: "CHAIR-001",
            variantSku: "CHAIR-001-WHT",
            qty: 1,
          },
        ]
      : {
          updatedAt: "2026-12-01T03:00:00.000Z",
          lines: [
            {
              sku: "SOFA-001-BLK",
              slug: "SOFA-001",
              productName: base.name,
              variantLabel: base.colorName,
              unitPrice: base.priceAfterDiscount,
              imageUrl: IMAGE,
              quantity: 2,
              compareAtPrice: base.price,
              stock: base.stock,
              colorHex: base.colorHex,
            },
            {
              sku: "CHAIR-001-WHT",
              slug: "CHAIR-001",
              productName: "Gamma Lounge Chair",
              variantLabel: "White",
              unitPrice: 750000,
              imageUrl: IMAGE,
              quantity: 1,
              compareAtPrice: null,
              stock: base.stock,
              colorHex: "#F2F0EB",
            },
          ],
        };
  const key = target === "old" ? "khena.cart.v2" : "khena.cart.v1";
  await page.addInitScript(
    ([storageKey, value]) => window.localStorage.setItem(storageKey, value),
    [key, JSON.stringify(entry)] as const,
  );
}

async function openAbout(page: Page, app: { webclient: (path: string) => string }) {
  await page.goto(app.webclient("/about"));
  await stabilize(page);
}

test("cart drawer empty", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shell");
  await openAbout(page, app);
  await page.getByRole("button", { name: /^Cart/ }).click();
  await page.waitForTimeout(700);
  await expect(page).toHaveScreenshot("cart-empty.png");
});

test("cart drawer with items", async ({ page, app, parityTarget }) => {
  await useClientScenario(page, app, "wc-shell");
  await seedCart(page, parityTarget);
  await openAbout(page, app);
  await page.getByRole("button", { name: /^Cart/ }).click();
  await page.waitForTimeout(700);
  await expect(page).toHaveScreenshot("cart-filled.png");
});

test("account drawer sign in", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-account-guest");
  await openAbout(page, app);
  await page.getByRole("button", { name: "Account" }).click();
  await page.waitForTimeout(700);
  await expect(page).toHaveScreenshot("account-signin.png");
});

test("account drawer sign in rejected", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-account-guest");
  await openAbout(page, app);
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByLabel("Email", { exact: true }).fill("dewi@example.com");
  await page.getByLabel("Password").fill("abcd1234");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByText(/Invalid login/)).toBeVisible();
  await page.waitForTimeout(700);
  await expect(page).toHaveScreenshot("account-signin-error.png");
});

test("account drawer sign up form with validation errors", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-account-guest");
  await openAbout(page, app);
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByRole("button", { name: "Create Account" }).click();
  await expect(page.getByText("Email is required")).toBeVisible();
  await page.waitForTimeout(700);
  await expect(page).toHaveScreenshot("account-signup-validation.png");
});

test("account drawer sign up rejected", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-account-guest");
  await openAbout(page, app);
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Full Name").fill("Dewi Lestari");
  await page.getByLabel("Email", { exact: true }).fill("dewi@example.com");
  await page.getByLabel("Phone").fill("081234567890");
  await page.getByLabel("Password").fill("abcd1234");
  await page.getByRole("button", { name: "Create Account" }).click();
  await expect(page.getByText("An account with this email already exists.")).toBeVisible();
  await page.waitForTimeout(700);
  await expect(page).toHaveScreenshot("account-signup-error.png");
});

test("account drawer signed in with saved pieces", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-account-user");
  await openAbout(page, app);
  await page.getByRole("button", { name: "Account" }).click();
  await expect(page.getByText("Dewi Lestari")).toBeVisible();
  await page.waitForTimeout(900);
  await expect(page).toHaveScreenshot("account-signed-in.png");
});

test("account page profile tab", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-account-user");
  await page.goto(app.webclient("/account"));
  await expect(page.getByRole("heading", { level: 1, name: "Dewi Lestari" })).toBeVisible();
  // Website baru menambah strip tab (Profile | Orders, keputusan owner K24) yang tidak ada di lama.
  // Baseline membandingkan isi tab Profile, jadi strip itu disembunyikan.
  await page.addStyleTag({ content: '[role="tablist"]{display:none!important}' });
  await stabilize(page);
  await expect(page).toHaveScreenshot("account-page.png", { fullPage: true });
});

test("forgot password", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shell");
  await page.goto(app.webclient("/forgot-password"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("forgot-password.png", { fullPage: true });
});

test("reset password form", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shell");
  await page.goto(app.webclient("/reset-password?token=parity-token"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("reset-password.png", { fullPage: true });
});

test("reset password with invalid link", async ({ page, app }) => {
  await useClientScenario(page, app, "wc-shell");
  await page.goto(app.webclient("/reset-password?error=INVALID_TOKEN"));
  await stabilize(page);
  await expect(page).toHaveScreenshot("reset-password-invalid.png", { fullPage: true });
});
