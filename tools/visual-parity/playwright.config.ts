import { defineConfig } from "@playwright/test";
import type { ParityTarget } from "./helpers/apps";

const here = import.meta.dirname;
// Repo lama sebagai folder saudara monorepo; di git worktree lokasinya bisa diganti lewat env.
const legacy = (name: string) => `${process.env.PARITY_LEGACY_DIR ?? `${here}/../../..`}/${name}`;

export default defineConfig({
  testDir: "./specs",
  testMatch: "**/*.parity.ts",
  workers: 1,
  fullyParallel: false,
  reporter: [["list"]],
  snapshotPathTemplate: "{testDir}/../__screenshots__/{testFileName}/{arg}{ext}",
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled", caret: "hide" },
  },
  use: {
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: "en-US",
    timezoneId: "Asia/Jakarta",
    // Opsional: pakai Chromium yang sudah terpasang kalau versi Playwright tidak cocok dengan cache browser.
    launchOptions: process.env.PARITY_CHROMIUM_PATH
      ? { executablePath: process.env.PARITY_CHROMIUM_PATH }
      : {},
  },
  projects: [
    { name: "old", use: { parityTarget: "old" as ParityTarget } },
    { name: "new", use: { parityTarget: "new" as ParityTarget }, dependencies: ["old"] },
  ],
  webServer: [
    {
      command: "bun mock-api.ts --port 5998 --set old",
      cwd: here,
      url: "http://localhost:5998/assets/ping.png",
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: "bun mock-api.ts --port 5999 --set new",
      cwd: here,
      url: "http://localhost:5999/assets/ping.png",
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: "bun mock-api.ts --port 9000 --assets-only",
      cwd: here,
      url: "http://localhost:9000/assets/ping.png",
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: "bunx vite --port 5273 --strictPort",
      cwd: legacy("khena-backpanel"),
      env: { VITE_API_BASE_URL: "http://localhost:5998/api" },
      url: "http://localhost:5273",
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: "bunx vite --port 5373 --strictPort",
      cwd: `${here}/../../apps/webadmin`,
      env: { VITE_API_BASE_URL: "http://localhost:5999" },
      url: "http://localhost:5373",
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: "bunx next dev --port 3100",
      cwd: legacy("khena-website"),
      env: {
        NEXT_PUBLIC_API_BASE_URL: "http://localhost:5998/api",
        NEXT_PUBLIC_APP_URL: "http://localhost:3100",
        NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER: "6281234567890",
      },
      url: "http://localhost:3100/about",
      reuseExistingServer: true,
      timeout: 180_000,
    },
    {
      command: "bunx next dev --port 3200",
      cwd: `${here}/../../apps/webclient`,
      env: {
        NEXT_PUBLIC_API_BASE_URL: "http://localhost:5999",
        NEXT_PUBLIC_APP_URL: "http://localhost:3200",
        NEXT_PUBLIC_MEDIA_BASE_URL: "http://localhost:9000/assets",
        NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER: "6281234567890",
        PARITY_MODE: "1",
      },
      url: "http://localhost:3200/about",
      reuseExistingServer: true,
      timeout: 180_000,
    },
  ],
});
