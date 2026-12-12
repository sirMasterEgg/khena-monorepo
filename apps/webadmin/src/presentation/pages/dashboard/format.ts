/** Format angka Rupiah, mis. formatIDR(12450000) → "Rp 12.450.000". */
export function formatIDR(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

/**
 * Rupiah ringkas untuk label sumbu grafik supaya tidak melebar dan overflow.
 * mis. 4500000 → "Rp 4,5M", 420000000 → "Rp 420M", 12000 → "Rp 12K".
 */
export function formatIDRCompact(value: number): string {
  const opts = { maximumFractionDigits: 1 } as const;
  if (value >= 1_000_000_000) {
    return `Rp ${(value / 1_000_000_000).toLocaleString("id-ID", opts)}B`;
  }
  if (value >= 1_000_000) {
    return `Rp ${(value / 1_000_000).toLocaleString("id-ID", opts)}M`;
  }
  if (value >= 1_000) {
    return `Rp ${Math.round(value / 1_000).toLocaleString("id-ID")}K`;
  }
  return `Rp ${value}`;
}
