import { isAppError } from "../../application/shared/app-error";

/** Terjemahan pesan BAD_REQUEST backend yang dikenal. Pesan lain ditampilkan apa adanya. */
const BAD_REQUEST_MESSAGES: Record<string, string> = {
  "category has products": "Kategori masih memiliki produk.",
  "color is in use": "Warna masih dipakai oleh varian produk.",
  "room type is in use": "Room type masih dipakai oleh category.",
  "finish is in use": "Finish masih dipakai oleh warna.",
  "base sku already exists": "Base SKU sudah dipakai produk lain.",
  "sku already exists": "SKU varian sudah dipakai.",
  "invalid dimension": "Dimensi harus bilangan bulat lebih dari 0.",
  "role is in use": "Role masih dipakai oleh administrator.",
  "insufficient stock": "Stok tidak mencukupi.",
  "invalid hex code": "Kode warna harus berformat #RRGGBB.",
  "invalid slug": "Slug hanya boleh huruf kecil, angka, dan tanda hubung.",
  "invalid base sku": "Base SKU hanya boleh huruf besar, angka, dan tanda hubung.",
  "invalid price": "Harga harus bilangan bulat lebih dari 0.",
  "invalid weight": "Berat harus bilangan bulat gram (1–1.000.000).",
  "invalid quantity": "Jumlah tidak valid.",
  "invalid note": "Catatan harus 3–500 karakter.",
  "compare at price must be greater than price": "Harga coret harus lebih besar dari harga.",
  "base sku cannot be changed": "Base SKU tidak bisa diubah setelah produk punya varian.",
  "product must have at least one variant": "Produk harus punya minimal satu varian.",
  "published product requires a visible variant":
    "Produk yang dipublikasikan wajib punya minimal satu varian yang tampil.",
  "online order has not been paid": "Order online yang belum dibayar hanya bisa dibatalkan.",
  "tracking number is required to ship order": "Nomor resi wajib diisi untuk status Dikirim.",
  "system role cannot be modified": "Role sistem tidak bisa diubah atau dihapus.",
  "cannot delete your own account": "Anda tidak bisa menghapus akun sendiri.",
  "invalid email or password": "Email atau password salah.",
  "invalid current password": "Password lama salah.",
  "variant does not belong to product": "Varian bukan milik produk ini.",
  "duplicate variant sku in request": "SKU varian tidak boleh dobel.",
  "administrator has no login": "Administrator ini belum punya akun login.",
  "supplier already exists": "Nama supplier sudah dipakai.",
  "supplier still has purchase orders":
    "Supplier masih punya purchase order. Hapus atau batalkan PO-nya dulu.",
  "received purchase order cannot be deleted":
    "Purchase order yang sudah diterima tidak bisa dihapus.",
  "invalid status transition": "Perubahan status tersebut tidak diizinkan.",
  "purchase order can no longer be edited": "Purchase order ini tidak bisa diubah lagi.",
  "products must not be empty": "Item purchase order tidak boleh kosong.",
  "duplicate product in items": "Ada produk yang ditambahkan dua kali.",
  "invalid unit cost": "Harga modal tidak valid.",
  "draft must have at least one product before ordering":
    "Draft harus punya minimal 1 item sebelum di-order.",
  "expected delivery date must not be before order date":
    "Tanggal pengiriman tidak boleh lebih awal dari tanggal order.",
  "marketplace order already recorded": "Order marketplace dengan ID ini sudah tercatat.",
  "order id already in use": "ID order ini sudah dipakai kanal atau marketplace lain.",
  "marketplace order not found": "Order marketplace tidak ditemukan.",
  "invalid csv file": "File CSV tidak valid.",
  "csv file has no rows": "File CSV tidak berisi baris data.",
  "too many rows": "Baris CSV terlalu banyak (maksimal 1000).",
  "order id is too long": "ID order terlalu panjang (maksimal 30 karakter).",
  "buyer name is required": "Nama pembeli wajib diisi.",
  "invalid marketplace": "Marketplace tidak valid.",
  "customer not found": "Customer tidak ditemukan.",
  "items must not be empty": "Item tidak boleh kosong.",
};

const PREFIX_MESSAGES: [string, (rest: string) => string][] = [
  ["insufficient stock for ", (sku) => `Stok tidak mencukupi untuk ${sku}.`],
  ["variant sku must start with ", (prefix) => `SKU varian harus diawali ${prefix}`],
  ["cannot change status from ", () => "Perubahan status tersebut tidak diizinkan."],
  ["unknown permission: ", (code) => `Permission tidak dikenal: ${code}`],
  ["sku not found: ", (list) => `SKU tidak ditemukan: ${list}`],
  [
    "revenue must be divisible by quantity for ",
    (sku) => `Revenue harus habis dibagi qty untuk ${sku}.`,
  ],
  ["missing csv columns: ", (cols) => `Kolom CSV kurang: ${cols}`],
  ["product not available: ", (sku) => `Produk tidak tersedia: ${sku}`],
  ["order already in status ", (status) => `Order sudah berstatus ${status}.`],
];

function translateBadRequest(message: string): string {
  const exact = BAD_REQUEST_MESSAGES[message];
  if (exact) return exact;
  for (const [prefix, build] of PREFIX_MESSAGES) {
    if (message.startsWith(prefix)) return build(message.slice(prefix.length));
  }
  return message;
}

/** Teks Indonesia untuk notifikasi, dari `AppError.code`. Klien membedakan error lewat code, bukan teks. */
export function errorMessage(error: unknown): string {
  if (!isAppError(error)) return "Terjadi kesalahan. Coba lagi.";
  switch (error.code) {
    case "VALIDATION_ERROR":
      return "Data tidak valid. Periksa kembali isian Anda.";
    case "UNAUTHORIZED":
      return "Sesi Anda berakhir. Silakan masuk kembali.";
    case "FORBIDDEN":
      return "Anda tidak punya akses untuk aksi ini.";
    case "NOT_FOUND":
      return "Data tidak ditemukan atau sudah dihapus.";
    case "CONFLICT": {
      // Sebagian CONFLICT adalah aturan relasi ("category has products"), bukan duplikat.
      const known = BAD_REQUEST_MESSAGES[error.message];
      return known ?? `Data sudah ada: ${error.message}`;
    }
    case "BAD_REQUEST":
      return translateBadRequest(error.message);
    case "PAYLOAD_TOO_LARGE":
      return "Ukuran file maksimal 5 MB.";
    case "UNSUPPORTED_MEDIA_TYPE":
      return "Format file harus JPG, PNG, atau WebP.";
    case "NETWORK_ERROR":
      return "Tidak dapat terhubung ke server.";
    default:
      return "Terjadi kesalahan. Coba lagi.";
  }
}

/** Kode error untuk log (tanpa pesan). */
export function codeOf(error: unknown): string {
  return isAppError(error) ? error.code : "UNKNOWN";
}
