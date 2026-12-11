/**
 * Pengganti `expect(promise).rejects` di integration test. Pada `bun test` (terlihat di Windows,
 * Bun 1.3.13) `.rejects` menggantung kalau promise-nya menunggu query PostgreSQL: query berikutnya
 * tidak pernah terkirim dan transaksi tertinggal terbuka. Di sini promise di-`await` biasa dulu,
 * baru error-nya diperiksa.
 */
export function rejectionOf(promise: Promise<unknown>): Promise<Error> {
  return promise.then(
    () => {
      throw new Error("expected promise to reject");
    },
    (error: unknown) => error as Error,
  );
}
