import { both } from "./lib";
import {
  categoryCountFixtures,
  landingFallback,
  landingFilled,
  shopFixtures,
} from "./webclient-catalog";
import { webclientCommon } from "./webclient-data";

/** Skenario webclient. Tiap tahap instruksi 17 menambah skenarionya di sini. */
export function generateWebclient(): void {
  // Tahap 1: shell (navbar, footer, mega menu, mobile menu, pencarian) di halaman statis /about.
  both("wc-shell", () => ({ ...webclientCommon() }));

  // Tahap 2: landing, shop, categories, collections, pencarian dengan hasil.
  both("wc-landing", () => ({ ...webclientCommon(), ...landingFilled() }));
  both("wc-landing-fallback", () => ({ ...webclientCommon(), ...landingFallback() }));
  both("wc-shop", () => ({ ...webclientCommon(), ...shopFixtures() }));
  both("wc-categories", () => ({ ...webclientCommon(), ...categoryCountFixtures() }));
}
