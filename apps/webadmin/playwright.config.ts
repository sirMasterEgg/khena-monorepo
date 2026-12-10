import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:5174",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "en-US",
    timezoneId: "Asia/Jakarta",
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
      command: "bunx vite --port 5174 --strictPort",
      url: "http://localhost:5174",
      env: { VITE_API_BASE_URL: "http://localhost:5100" },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
