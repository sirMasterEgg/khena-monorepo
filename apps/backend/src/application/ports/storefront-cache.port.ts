/**
 * Cache data storefront (K53). `invalidate` sinkron dari sisi pemanggil dan tidak pernah melempar:
 * adapter mengirim request di latar belakang, sehingga webclient yang mati tidak menggagalkan atau
 * memperlambat aksi admin (cache 300 detik tetap menjadi cadangan).
 */
export interface StorefrontCache {
  invalidate(tags: string[]): void;
}
