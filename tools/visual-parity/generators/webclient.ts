import { both } from "./lib";
import { webclientCommon } from "./webclient-data";

/** Skenario webclient. Tiap tahap instruksi 17 menambah skenarionya di sini. */
export function generateWebclient(): void {
  // Tahap 1: shell (navbar, footer, mega menu, mobile menu, pencarian) di halaman statis /about.
  both("wc-shell", () => ({ ...webclientCommon() }));
}
