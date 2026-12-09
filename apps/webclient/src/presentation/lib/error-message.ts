import { isAppError } from "../../application/shared/app-error";

/** Terjemahan pesan BAD_REQUEST/CONFLICT backend yang dikenal. Pesan lain ditampilkan apa adanya. */
const KNOWN: Record<string, string> = {
  "phone already exists": "Nomor telepon sudah terdaftar.",
  "email already exists": "Email sudah terdaftar.",
  "user already exists": "Email sudah terdaftar.",
  "invalid email or password": "Email atau password salah.",
  "invalid current password": "Password lama salah.",
  "invalid name": "Nama tidak valid.",
  "invalid email": "Email tidak valid.",
  "invalid phone": "Nomor telepon tidak valid.",
  "invalid postal code": "Kode pos harus 5 digit.",
  "password must be 8-128 characters and contain letters and numbers":
    "Password harus 8–128 karakter dan berisi huruf serta angka.",
  "only name and phone can be updated": "Hanya nama dan telepon yang bisa diubah.",
};

function translate(message: string): string {
  const known = KNOWN[message];
  if (known) return known;
  if (message.startsWith("insufficient stock for "))
    return `Stok tidak mencukupi untuk ${message.slice("insufficient stock for ".length)}.`;
  if (message.startsWith("product not available: "))
    return `Produk tidak tersedia: ${message.slice("product not available: ".length)}.`;
  return message;
}

/** Teks Indonesia untuk pesan ke pengguna, dari `AppError.code`. */
export function errorMessage(error: unknown): string {
  if (!isAppError(error)) return "Terjadi kesalahan. Coba lagi.";
  switch (error.code) {
    case "VALIDATION_ERROR":
      return "Data tidak valid. Periksa kembali isian Anda.";
    case "UNAUTHORIZED":
      return translate(error.message) === error.message
        ? "Sesi Anda berakhir. Silakan masuk kembali."
        : translate(error.message);
    case "NOT_FOUND":
      return "Data tidak ditemukan.";
    case "RATE_LIMITED":
      return "Terlalu banyak percobaan. Coba lagi sebentar lagi.";
    case "SHIPPING_ERROR":
      return "Ongkir ke kode pos ini tidak tersedia.";
    case "PAYMENT_ERROR":
      return "Pembayaran gagal dibuat, silakan coba lagi.";
    case "NETWORK_ERROR":
      return "Tidak dapat terhubung ke server.";
    case "BAD_REQUEST":
    case "CONFLICT":
      return translate(error.message);
    default:
      return "Terjadi kesalahan. Coba lagi.";
  }
}

export function codeOf(error: unknown): string {
  return isAppError(error) ? error.code : "UNKNOWN";
}
