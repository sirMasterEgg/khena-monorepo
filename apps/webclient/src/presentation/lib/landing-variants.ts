/**
 * Varian tampilan section Signature Collection di landing.
 * - "block"    : satu judul + satu gambar dari CMS (section signatureCollection)
 * - "carousel" : carousel banyak koleksi dari GET /api/collections
 *
 * Anotasi tipe union-nya WAJIB ditulis eksplisit; kalau tidak, TypeScript menyempitkannya ke
 * literal dan cabang varian lain dianggap unreachable. Dulu varian ini diatur lewat site settings
 * mock; sekarang konstanta (keputusan K25).
 */
export const SIGNATURE_COLLECTION_VARIANT: "block" | "carousel" = "block";

/** Interval auto-advance carousel koleksi, dulu `siteSettings.collectionCarouselIntervalMs`. */
export const COLLECTION_CAROUSEL_INTERVAL_MS = 5500;
