/** Batas upload gambar section CMS (sama dengan backend, K70). */
export const PAGES_MAX_IMAGE_BYTES = 500 * 1024 * 1024;
export const PAGES_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PAGES_ACCEPTED_IMAGE_TYPES = PAGES_IMAGE_MIME_TYPES.join(",");
export const PAGES_IMAGE_TYPE_MESSAGE = "File must be JPG, PNG, or WebP.";
/** Batas PDF katalog (sama dengan backend, K34). */
export const CATALOGUE_MAX_PDF_BYTES = 50 * 1024 * 1024;
export const CATALOGUE_TOO_LARGE_MESSAGE = "File must be 50 MB or smaller";
