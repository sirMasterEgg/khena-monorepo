import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    // Kompilasi pertama `next dev` lambat.
    navigationTimeout: 30_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      // Backend KHUSUS e2e: DB khena_test, provider fake, port 5100 (03 §1.3).
      command: "bun run --cwd ../backend start:e2e",
      url: "http://localhost:5100/api/health",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // `next dev` tidak bisa berjalan ganda di folder yang sama: hentikan `bun run dev` sebelum e2e.
      command: "bunx next dev --port 3100",
      url: "http://localhost:3100",
      env: {
        NEXT_PUBLIC_API_BASE_URL: "http://localhost:5100",
        NEXT_PUBLIC_APP_URL: "http://localhost:3100",
        NEXT_PUBLIC_MEDIA_BASE_URL: "http://localhost:9010/khena-media-test",
      },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
