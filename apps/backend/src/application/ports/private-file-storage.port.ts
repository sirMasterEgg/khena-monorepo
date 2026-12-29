import type { StoredObject } from "./file-storage.port";

/**
 * Penyimpanan file pengunjung yang hanya boleh dibuka admin (CV, lampiran pesan). Sengaja tanpa
 * `publicUrl`: satu-satunya jalan membacanya adalah use case unduhan yang diperiksa izinnya (K67, K68).
 */
export interface PrivateFileStorage {
  /** Penanda tipe: `FileStorage` (bucket publik) gagal typecheck kalau dipasang di sini. */
  readonly visibility: "private";
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
  /** Baca objek; error kalau tidak ada. */
  get(key: string): Promise<StoredObject>;
}
