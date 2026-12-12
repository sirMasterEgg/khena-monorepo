export interface StockAlertInfo {
  sku: string;
  productName: string;
  minStockAlert: number;
}

export interface StockAlert {
  kind: "low" | "out";
  sku: string;
  productName: string;
  qty: number;
}

/**
 * Peringatan hanya saat saldo MELEWATI batas, bukan setiap mutasi di bawah batas. Definisi "menipis"
 * dan "habis" sama dengan laporan stok (drizzle-stock.query.ts). Saldo yang tidak ada di map = 0.
 */
export function detectStockAlerts(
  variantIds: readonly string[],
  before: ReadonlyMap<string, number>,
  after: ReadonlyMap<string, number>,
  info: ReadonlyMap<string, StockAlertInfo>,
): StockAlert[] {
  return variantIds.flatMap((variantId): StockAlert[] => {
    const variant = info.get(variantId);
    if (!variant) return [];
    const { sku, productName, minStockAlert } = variant;
    const previous = before.get(variantId) ?? 0;
    const qty = after.get(variantId) ?? 0;
    if (previous > 0 && qty <= 0) return [{ kind: "out", sku, productName, qty }];
    const crossedMinimum =
      minStockAlert > 0 && qty > 0 && qty <= minStockAlert && previous > minStockAlert;
    return crossedMinimum ? [{ kind: "low", sku, productName, qty }] : [];
  });
}
