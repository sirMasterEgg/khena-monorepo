import { rmSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import type { AppUrls } from "./apps";
import { applyDivergences, NEW_ONLY_CSS } from "./divergences";

const FIXED_TIME = new Date("2026-12-01T03:00:00Z");

/** Pilih skenario fixture + bekukan waktu. Panggil SEBELUM page.goto. */
export async function useScenario(page: Page, app: AppUrls, scenario: string): Promise<void> {
  if (app.target === "new") await stubTurnstile(page);
  await applyDivergences(page, app.target);
  await page.clock.setFixedTime(FIXED_TIME);
  await page.context().addCookies([
    { name: "parity_scenario", value: scenario, url: app.apiOrigin },
    { name: "parity_scenario", value: scenario, url: app.appOrigin },
  ]);
  await page.setExtraHTTPHeaders({ "x-parity-scenario": scenario });
}

/** Matikan animasi, tunggu font dan jaringan tenang. Panggil setelah goto. */
export async function stabilize(page: Page): Promise<void> {
  await page.addStyleTag({
    content: `nextjs-portal{display:none!important}.tsqd-parent-container,.tsqd-open-btn-container{display:none!important}${NEW_ONLY_CSS}*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}`,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
  await revealAll(page);
}

/**
 * Gulir seluruh halaman sekali supaya animasi reveal (IntersectionObserver) dan gambar lazy
 * di bawah fold terpicu sebelum screenshot, lalu kembali ke atas.
 */
async function revealAll(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const step = Math.max(window.innerHeight / 2, 200);
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    window.scrollTo(0, 0);
  });
  // `animation:none` di stabilize membuang keyframe reveal, sehingga elemen yang sudah terpicu tetap
  // memakai `opacity-0`. Paksa ke keadaan akhir animasi.
  await page.addStyleTag({
    content: '[class*="animate-reveal"]{opacity:1!important;transform:none!important}',
  });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(200);
}

/**
 * Pengganti script Turnstile: langsung memberi token uji. Yang asli menolak jam browser yang dibekukan
 * (`setFixedTime`, error 200100) dan butuh internet.
 */
async function stubTurnstile(page: Page): Promise<void> {
  await page.route("https://challenges.cloudflare.com/turnstile/**", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `(() => {
  const widgets = new Map();
  window.turnstile = {
    render: (_container, options) => {
      const id = String(widgets.size + 1);
      widgets.set(id, options);
      return id;
    },
    execute: (id) => widgets.get(id)?.callback("XXXX.DUMMY.TOKEN.XXXX"),
    reset: () => {},
    remove: () => {},
  };
})();`,
    }),
  );
}

/**
 * Skenario untuk halaman webclient. Website lama memanggil API dari server Next (tanpa cookie browser),
 * jadi skenario juga diset lewat kontrol `/__scenario` di mock API. Webclient baru memakai cookie
 * `parity_scenario` (PARITY_MODE=1). Panggil SEBELUM page.goto.
 */
export async function useClientScenario(page: Page, app: AppUrls, scenario: string): Promise<void> {
  if (app.target === "new") await stubTurnstile(page);
  await applyDivergences(page, app.target);
  if (app.target === "old") {
    // `next dev` website lama menyimpan hasil fetch `revalidate` di disk; tanpa dibuang, skenario
    // berikutnya pada URL API yang sama mendapat data skenario sebelumnya.
    const legacyRoot =
      process.env.PARITY_LEGACY_DIR ?? join(import.meta.dirname, "..", "..", "..", "..");
    rmSync(join(legacyRoot, "khena-website", ".next", "dev", "cache", "fetch-cache"), {
      recursive: true,
      force: true,
    });
  }
  await fetch(`${app.apiOrigin}/__scenario?name=${encodeURIComponent(scenario)}`);
  await page.clock.setFixedTime(FIXED_TIME);
  await page.context().addCookies([
    { name: "parity_scenario", value: scenario, url: app.apiOrigin },
    { name: "parity_scenario", value: scenario, url: app.clientOrigin },
  ]);
  await page.setExtraHTTPHeaders({
    "x-parity-scenario": scenario,
    // Membuang folder cache di atas tidak mengosongkan cache di MEMORI `next dev` website lama. Header ini
    // membuat dev server melewatinya (perilaku "hard refresh"), supaya hasil tidak bergantung urutan test.
    ...(app.target === "old" ? { "cache-control": "no-cache" } : {}),
  });
}
