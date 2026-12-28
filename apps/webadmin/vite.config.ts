import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

/** Kunci uji resmi Cloudflare: hasilnya selalu sama, tidak menahan bot. */
const TURNSTILE_TEST_SITE_KEY = /^[123]x0+(AA|AB|BB|FF)$/;

export default defineConfig(({ command, mode }) => {
  // Env Vite tidak diperiksa saat build, jadi diperiksa di sini: build gagal, bukan halaman login (K66).
  const siteKey = loadEnv(mode, import.meta.dirname, "VITE_").VITE_TURNSTILE_SITE_KEY;
  if (command === "build" && (!siteKey || TURNSTILE_TEST_SITE_KEY.test(siteKey))) {
    throw new Error(
      "VITE_TURNSTILE_SITE_KEY must be a real Turnstile site key (not a Cloudflare test key) for vite build",
    );
  }
  return {
    plugins: [react()],
    resolve: {
      alias: { "@": path.resolve(import.meta.dirname, "src") },
    },
  };
});
