// Satu-satunya tempat membaca process.env (lihat 00 §9).
// Variabel NEXT_PUBLIC_* harus ditulis literal supaya di-inline oleh Next saat build.
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing env: ${name}`);
  return value;
}

const WHATSAPP_PLACEHOLDER = "62XXXXXXXXXX";
const WHATSAPP_NUMBER = /^62[0-9]{8,13}$/;

/**
 * Nomor WhatsApp toko di footer (K35, K47). NEXT_PUBLIC_* dan NODE_ENV di-inline saat `next build`, jadi
 * placeholder di production harus menggagalkan build, bukan diam-diam tampil ke pembeli.
 * Development/test boleh placeholder supaya `next dev`, e2e, dan parity tetap jalan tanpa nomor asli.
 */
function whatsappOrderNumber(value: string | undefined): string {
  if (process.env.NODE_ENV !== "production") return value || WHATSAPP_PLACEHOLDER;
  if (!value || !WHATSAPP_NUMBER.test(value)) {
    throw new Error(
      "NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER must be a real WhatsApp number (62 followed by 8-13 digits, not the 62XXXXXXXXXX placeholder) when NODE_ENV=production",
    );
  }
  return value;
}

const MIN_REVALIDATE_SECRET_LENGTH = 32;

/**
 * Secret bersama dengan backend untuk `POST /api/revalidate` (K53). Server-only: di browser variabelnya
 * memang tidak ada, jadi tidak boleh divalidasi di sana. Production wajib mengisinya (pola K47);
 * development/test boleh kosong, endpoint-nya lalu menolak semua request.
 */
function revalidateSecret(value: string | undefined): string {
  if (typeof window !== "undefined") return "";
  if (
    process.env.NODE_ENV === "production" &&
    (value?.length ?? 0) < MIN_REVALIDATE_SECRET_LENGTH
  ) {
    throw new Error(
      `REVALIDATE_SECRET must be at least ${MIN_REVALIDATE_SECRET_LENGTH} characters when NODE_ENV=production`,
    );
  }
  return value ?? "";
}

export const env = {
  /** Base URL backend TANPA /api, mis. http://localhost:5000 */
  apiBaseUrl: required("NEXT_PUBLIC_API_BASE_URL", process.env.NEXT_PUBLIC_API_BASE_URL),
  /** URL publik webclient, mis. http://localhost:3000 */
  appUrl: required("NEXT_PUBLIC_APP_URL", process.env.NEXT_PUBLIC_APP_URL),
  /** Base URL publik file gambar (sama dengan MEDIA_PUBLIC_BASE_URL backend). */
  mediaBaseUrl: required("NEXT_PUBLIC_MEDIA_BASE_URL", process.env.NEXT_PUBLIC_MEDIA_BASE_URL),
  /** Nomor WhatsApp toko (62xxxxxxxxxx), dipakai tautan wa.me di footer. */
  whatsappOrderNumber: whatsappOrderNumber(process.env.NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER),
  /** Hanya server, lihat `revalidateSecret`. */
  revalidateSecret: revalidateSecret(process.env.REVALIDATE_SECRET),
  /** Hanya server: harness visual-parity meneruskan cookie `parity_scenario` sebagai header (10 §1.3). */
  parityMode: process.env.PARITY_MODE === "1",
};
