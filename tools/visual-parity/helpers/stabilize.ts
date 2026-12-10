import type { Page } from "@playwright/test";
import type { AppUrls } from "./apps";

const FIXED_TIME = new Date("2026-12-01T03:00:00Z");

/** Pilih skenario fixture + bekukan waktu. Panggil SEBELUM page.goto. */
export async function useScenario(page: Page, app: AppUrls, scenario: string): Promise<void> {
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
    content:
      "nextjs-portal{display:none!important}.tsqd-parent-container,.tsqd-open-btn-container{display:none!important}*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
}

/**
 * Skenario untuk halaman webclient. Website lama memanggil API dari server Next (tanpa cookie browser),
 * jadi skenario juga diset lewat kontrol `/__scenario` di mock API. Webclient baru memakai cookie
 * `parity_scenario` (PARITY_MODE=1). Panggil SEBELUM page.goto.
 */
export async function useClientScenario(page: Page, app: AppUrls, scenario: string): Promise<void> {
  await fetch(`${app.apiOrigin}/__scenario?name=${encodeURIComponent(scenario)}`);
  await page.clock.setFixedTime(FIXED_TIME);
  await page.context().addCookies([
    { name: "parity_scenario", value: scenario, url: app.apiOrigin },
    { name: "parity_scenario", value: scenario, url: app.clientOrigin },
  ]);
  await page.setExtraHTTPHeaders({ "x-parity-scenario": scenario });
}
