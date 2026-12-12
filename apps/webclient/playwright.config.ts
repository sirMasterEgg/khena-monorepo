import { defineConfig, devices } from "@playwright/test";

// Port boleh diganti lewat env (mis. beberapa sesi e2e paralel di mesin yang sama); default sesuai 00 §8.2.
const API_PORT = process.env.E2E_API_PORT ?? "5100";
const APP_PORT = process.env.E2E_APP_PORT ?? "3100";
const API_URL = `http://localhost:${API_PORT}`;
const APP_URL = `http://localhost:${APP_PORT}`;
// Nilai dummy lokal; backend dan webclient e2e harus memakai secret yang sama (K53).
const REVALIDATE_SECRET = "e2e-revalidate-secret-dummy-0123456789abcdef";
// Dipakai spec revalidate untuk memanggil endpoint langsung.
process.env.E2E_REVALIDATE_SECRET = REVALIDATE_SECRET;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: APP_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "en-US",
    timezoneId: "Asia/Jakarta",
    // Kompilasi pertama `next dev` lambat.
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Opsional: pakai Chromium yang sudah terpasang kalau versi Playwright tidak cocok dengan cache browser.
        launchOptions: process.env.E2E_CHROMIUM_PATH
          ? { executablePath: process.env.E2E_CHROMIUM_PATH }
          : {},
      },
    },
  ],
  webServer: [
    {
      // Backend KHUSUS e2e: DB khena_test, provider fake (03 §1.3). Env proses menimpa `.env.test`,
      // jadi port dan origin ikut port yang dipilih lewat E2E_API_PORT / E2E_APP_PORT.
      command: "bun run --cwd ../backend start:e2e",
      url: `${API_URL}/api/health`,
      env: {
        PORT: API_PORT,
        BETTER_AUTH_URL: API_URL,
        APP_PUBLIC_URL: APP_URL,
        MIDTRANS_FINISH_REDIRECT_URL: `${APP_URL}/checkout/finish`,
        // Perubahan admin di backend e2e langsung membuang cache webclient e2e (K53).
        STOREFRONT_REVALIDATE_URL: `${APP_URL}/api/revalidate`,
        STOREFRONT_REVALIDATE_SECRET: REVALIDATE_SECRET,
      },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // `next dev` tidak bisa berjalan ganda di folder yang sama: hentikan `bun run dev` sebelum e2e.
      // Cache fetch `revalidate` (60 detik) disimpan di disk oleh `next dev`: dibuang tiap start supaya
      // spec tidak membaca daftar produk dari run sebelumnya (DB e2e di-reset antar run).
      command: `rm -rf .next/dev/cache/fetch-cache .next/cache/fetch-cache && bunx next dev --port ${APP_PORT}`,
      url: APP_URL,
      env: {
        NEXT_PUBLIC_API_BASE_URL: API_URL,
        NEXT_PUBLIC_APP_URL: APP_URL,
        NEXT_PUBLIC_MEDIA_BASE_URL: "http://localhost:9010/khena-media-test",
        REVALIDATE_SECRET,
      },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
