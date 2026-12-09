/** Persentase hemat dari harga coret, dibulatkan; null kalau tidak ada diskon. */
export function discountPercent(price: number, compareAtPrice: number | null): number | null {
  if (compareAtPrice === null || compareAtPrice <= price) return null;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}

/** Label stok di halaman detail: > 5 "Tersedia", 1–5 "Sisa N", 0 "Stok habis". */
export function stockLabel(stock: number): string {
  if (stock <= 0) return "Stok habis";
  if (stock <= 5) return `Sisa ${stock}`;
  return "Tersedia";
}
