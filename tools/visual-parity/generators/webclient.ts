import { both, writeScenario } from "./lib";
import { accountGuestErrorFixtures, accountUserFixtures } from "./webclient-account";
import {
  categoryCountFixtures,
  landingFallback,
  landingFilled,
  pdpNoImageFixtures,
  pdpNotFoundFixtures,
  pdpSaleFixtures,
  pdpSoldOutFixtures,
  shopFixtures,
} from "./webclient-catalog";
import {
  checkoutPromoInvalidFixtures,
  checkoutPromoOkFixtures,
  checkoutShippingFailsFixtures,
  checkoutShippingFixtures,
} from "./webclient-checkout";
import { webclientCommon } from "./webclient-data";
import {
  infoCareerFailedFixtures,
  infoCareerRejectedFixtures,
  infoContentFixtures,
  infoCoverFixtures,
  infoEmptyFixtures,
} from "./webclient-info";

/** Skenario webclient. Tiap tahap instruksi 17 menambah skenarionya di sini. */
export function generateWebclient(): void {
  // Tahap 1: shell (navbar, footer, mega menu, mobile menu, pencarian) di halaman statis /about.
  both("wc-shell", () => ({ ...webclientCommon() }));

  // Tahap 2: landing, shop, categories, collections, pencarian dengan hasil.
  both("wc-landing", () => ({ ...webclientCommon(), ...landingFilled() }));
  both("wc-landing-fallback", () => ({ ...webclientCommon(), ...landingFallback() }));
  both("wc-shop", () => ({ ...webclientCommon(), ...shopFixtures() }));
  both("wc-categories", () => ({ ...webclientCommon(), ...categoryCountFixtures() }));

  // Tahap 3: detail produk (diskon + stok habis, semua habis, tanpa gambar, tidak ditemukan).
  both("wc-pdp-sale", () => ({ ...webclientCommon(), ...pdpSaleFixtures() }));
  both("wc-pdp-soldout", () => ({ ...webclientCommon(), ...pdpSoldOutFixtures() }));
  both("wc-pdp-noimage", () => ({ ...webclientCommon(), ...pdpNoImageFixtures() }));
  both("wc-pdp-notfound", (set) => ({ ...webclientCommon(), ...pdpNotFoundFixtures(set) }));

  // Tahap 4: drawer keranjang/akun, halaman akun, lupa dan reset password.
  both("wc-account-guest", () => ({ ...webclientCommon(), ...accountGuestErrorFixtures() }));
  both("wc-account-user", () => ({ ...webclientCommon(), ...accountUserFixtures() }));

  // Tahap 5: checkout (ongkir, promo valid/invalid, ongkir gagal). Halaman finish tidak memanggil API.
  both("wc-checkout", () => ({ ...webclientCommon(), ...checkoutShippingFixtures() }));
  both("wc-checkout-promo-ok", () => ({ ...webclientCommon(), ...checkoutPromoOkFixtures() }));
  both("wc-checkout-promo-invalid", () => ({
    ...webclientCommon(),
    ...checkoutPromoInvalidFixtures(),
  }));
  both("wc-checkout-shipping-fails", () => ({
    ...webclientCommon(),
    ...checkoutShippingFailsFixtures(),
  }));

  // Tahap 6: halaman info, karier, katalog, dan kontak.
  both("wc-info", () => ({ ...webclientCommon(), ...infoContentFixtures() }));
  both("wc-info-empty", () => ({ ...webclientCommon(), ...infoEmptyFixtures() }));
  writeScenario("new", "wc-info-cover", { ...webclientCommon(), ...infoCoverFixtures() });
  both("wc-info-career-failed", () => ({ ...webclientCommon(), ...infoCareerFailedFixtures() }));
  both("wc-info-career-rejected", () => ({
    ...webclientCommon(),
    ...infoCareerRejectedFixtures(),
  }));
}
