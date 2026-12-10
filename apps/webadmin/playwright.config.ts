import { defineConfig, devices } from "@playwright/test";

// Port boleh diganti lewat env (mis. dua sesi e2e paralel di mesin yang sama); default sesuai 00 §8.2.
const API_PORT = process.env.E2E_API_PORT ?? "5100";
const APP_PORT = process.env.E2E_APP_PORT ?? "5174";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${APP_PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "en-US",
    timezoneId: "Asia/Jakarta",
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
      // Backend KHUSUS e2e: DB khena_test, provider fake, port 5100 (03 §1.3).
      command: "bun run --cwd ../backend start:e2e",
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `bunx vite --port ${APP_PORT} --strictPort`,
      url: `http://localhost:${APP_PORT}`,
      env: { VITE_API_BASE_URL: `http://localhost:${API_PORT}` },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
