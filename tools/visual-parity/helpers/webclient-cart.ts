import type { Page } from "@playwright/test";
import type { ParityTarget } from "./apps";

const IMAGE = "http://localhost:9000/assets/sofa-1.png";

/**
 * Isi keranjang sebelum halaman dimuat. Kedua app menyimpan keranjang di localStorage tapi dengan
 * kunci dan bentuk berbeda (lama `khena.cart.v2` array item, baru `khena.cart.v1` objek garis).
 */
export async function seedCart(page: Page, target: ParityTarget): Promise<void> {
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
