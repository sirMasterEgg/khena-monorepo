// Aturan validasi katalog yang dicerminkan di UI supaya error muncul sebelum request.
// Backend tetap penjaga utama (docs/instruksi/05 §4.2).

export const MAX_UPLOAD_FILES = 10;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export function isVariantSkuValid(baseSku: string, sku: string): boolean {
  const normalized = sku.trim().toUpperCase();
  return (
    normalized.startsWith(`${baseSku.trim().toUpperCase()}-`) &&
    /^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(normalized) &&
    normalized.length <= 64
  );
}

export function isCompareAtPriceValid(
  price: number,
  compareAtPrice: number | null | undefined,
): boolean {
  return compareAtPrice === null || compareAtPrice === undefined || compareAtPrice > price;
}

/** Slug otomatis dari nama, sama dengan aturan backend (placeholder form). */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

/** Pesan error untuk daftar file yang akan diunggah, atau null kalau valid. */
export function validateUploadFiles(files: readonly { size: number }[]): string | null {
  if (files.length === 0) return "Pilih minimal satu file.";
  if (files.length > MAX_UPLOAD_FILES) return `Maksimal ${MAX_UPLOAD_FILES} file sekali unggah.`;
  if (files.some((file) => file.size > MAX_UPLOAD_BYTES)) return "Ukuran file maksimal 5 MB.";
  return null;
}
