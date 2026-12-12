/** Ringkasan harga dan stok produk dari seluruh variannya. */
export interface NumberRange {
  min: number;
  max: number;
}

export interface VariantSummary {
  price: NumberRange | null;
  cost: NumberRange | null;
  /** Rata-rata margin antarvarian terhadap harga jual, persen bulat. */
  marginPercent: number | null;
  stock: number;
}

function range(values: number[]): NumberRange | null {
  return values.length > 0 ? { min: Math.min(...values), max: Math.max(...values) } : null;
}

export function summarizeVariants(
  variants: { price: number; capitalPrice: number; stock: number }[],
): VariantSummary {
  // Harga modal 0 = belum diisi (kolomnya default 0); ikut dihitung akan menghasilkan margin 100%.
  const withCost = variants.filter((v) => v.capitalPrice > 0);
  const margins = withCost
    .filter((v) => v.price > 0)
    .map((v) => (v.price - v.capitalPrice) / v.price);
  const total = margins.reduce((sum, margin) => sum + margin, 0);
  return {
    price: range(variants.map((v) => v.price)),
    cost: range(withCost.map((v) => v.capitalPrice)),
    marginPercent: margins.length > 0 ? Math.round((total / margins.length) * 100) : null,
    stock: variants.reduce((sum, v) => sum + v.stock, 0),
  };
}
