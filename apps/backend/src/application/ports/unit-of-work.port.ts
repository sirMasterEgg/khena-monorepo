/**
 * Kumpulan semua repository. Bertambah di setiap instruksi:
 * 04 → access, 05 → catalog, 06 → order. Tipe tiap property adalah interface
 * repository di domain, BUKAN kelas Drizzle.
 */
// biome-ignore lint/complexity/noBannedTypes: diisi instruksi 04
export type Repositories = {};

/**
 * Menjalankan beberapa operasi repository dalam SATU transaksi database.
 * `work` menerima repository yang terikat ke transaksi itu. Kalau `work`
 * melempar error, semua perubahan di-rollback.
 *
 * Aturan: JANGAN memanggil layanan luar (HTTP Midtrans/Biteship/S3) di dalam
 * `work`. Panggil sebelum atau sesudahnya (sama dengan backend lama).
 */
export interface UnitOfWork {
  run<T>(work: (repos: Repositories) => Promise<T>): Promise<T>;
}
