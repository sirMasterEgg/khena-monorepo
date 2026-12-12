// Helper format kecil khusus halaman Products.

const currencyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

/** Format angka Rupiah, mis. 2500000 → "Rp 2.500.000". */
export function formatCurrency(value: number): string {
  return currencyFormatter.format(value);
}

/** "Rp 4.500.000", "Rp 4.500.000 – Rp 6.000.000", atau "—" kalau tidak ada nilainya. */
export function formatCurrencyRange(range: { min: number; max: number } | null): string {
  if (!range) return "—";
  if (range.min === range.max) return formatCurrency(range.min);
  return `${formatCurrency(range.min)} – ${formatCurrency(range.max)}`;
}
