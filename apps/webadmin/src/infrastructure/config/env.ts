// Satu-satunya tempat membaca import.meta.env (lihat 00 §9).
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing env: ${name}`);
  return value;
}

export const env = {
  /** Base URL backend TANPA /api, mis. http://localhost:5000 */
  apiBaseUrl: required("VITE_API_BASE_URL", import.meta.env.VITE_API_BASE_URL),
  /** Site key Turnstile (K66). Kosong = kunci uji; `vite build` menolak keduanya (vite.config.ts). */
  turnstileSiteKey: import.meta.env.VITE_TURNSTILE_SITE_KEY || "1x00000000000000000000AA",
};
