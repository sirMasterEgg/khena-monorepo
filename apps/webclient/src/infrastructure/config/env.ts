// Satu-satunya tempat membaca process.env (lihat 00 §9).
// Variabel NEXT_PUBLIC_* harus ditulis literal supaya di-inline oleh Next saat build.
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing env: ${name}`);
  return value;
}

export const env = {
  /** Base URL backend TANPA /api, mis. http://localhost:5000 */
  apiBaseUrl: required("NEXT_PUBLIC_API_BASE_URL", process.env.NEXT_PUBLIC_API_BASE_URL),
  /** URL publik webclient, mis. http://localhost:3000 */
  appUrl: required("NEXT_PUBLIC_APP_URL", process.env.NEXT_PUBLIC_APP_URL),
  /** Base URL publik file gambar (sama dengan MEDIA_PUBLIC_BASE_URL backend). */
  mediaBaseUrl: required("NEXT_PUBLIC_MEDIA_BASE_URL", process.env.NEXT_PUBLIC_MEDIA_BASE_URL),
  /** Nomor WhatsApp tujuan fallback checkout (62xxxxxxxxxx). Placeholder dilarang di production. */
  whatsappOrderNumber: process.env.NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER ?? "62XXXXXXXXXX",
  /** Hanya server: harness visual-parity meneruskan cookie `parity_scenario` sebagai header (10 §1.3). */
  parityMode: process.env.PARITY_MODE === "1",
};
