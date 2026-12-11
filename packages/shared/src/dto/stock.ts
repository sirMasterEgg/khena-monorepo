import type { StockMovementReason } from "../enums";

/** Sumber baris aktivitas stok: ADJUSTMENT = penyesuaian manual, SYSTEM = selain itu (order, PO, POS, dll). */
export const STOCK_ACTIVITY_SOURCES = ["ADJUSTMENT", "SYSTEM"] as const;
export type StockActivitySource = (typeof STOCK_ACTIVITY_SOURCES)[number];

export const STOCK_REORDER_STATUSES = ["OUT_OF_STOCK", "RUNNING_LOW"] as const;
export type StockReorderStatus = (typeof STOCK_REORDER_STATUSES)[number];

export const STOCK_ADJUSTMENT_TYPES = ["increase", "decrease"] as const;
export type StockAdjustmentType = (typeof STOCK_ADJUSTMENT_TYPES)[number];

/** Body POST /api/admin/stocks/adjustments. */
export interface StockAdjustmentRequest {
  sku: string;
  adjustmentType: StockAdjustmentType;
  /** 1–100000. */
  quantity: number;
  reason?: string;
}

/** Respons POST /api/admin/stocks/adjustments. `id` = id baris ledger. */
export interface StockAdjustmentResultDto {
  id: string;
  sku: string;
  adjustmentType: StockAdjustmentType;
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  reason: string | null;
}

export interface StockBulkAdjustmentRowDto {
  /** Nomor baris data, mulai 1 (header tidak dihitung). */
  row: number;
  sku: string;
  status: "success" | "failed";
  error?: string;
}

/** Respons POST /api/admin/stocks/bulk-adjustments (multipart `file` CSV). */
export interface StockBulkAdjustmentResultDto {
  total: number;
  successCount: number;
  failedCount: number;
  results: StockBulkAdjustmentRowDto[];
}

/** Respons GET /api/admin/stocks/stats. */
export interface StockStatsDto {
  /** Jumlah varian aktif. */
  totalSku: number;
  /** Σ stok seluruh varian aktif. */
  totalInventory: number;
  totalOutOfStock: number;
  totalRunningLow: number;
  /** Jumlah baris ledger yang dibuat hari ini (Asia/Jakarta). */
  totalUpdatesToday: number;
  /** Σ stok × harga modal (rupiah). */
  stockValue: number;
}

/** Item GET /api/admin/stocks/adjustments/activity. */
export interface StockActivityItemDto {
  id: string;
  source: StockActivitySource;
  sku: string;
  productName: string;
  /** Bertanda: positif masuk, negatif keluar. */
  quantity: number;
  reasonCode: StockMovementReason;
  /** Catatan bebas (`note` ledger), null kalau tidak ada. */
  reason: string | null;
  /** String actor kolom audit (`admin:<id>`, `system`, ...). */
  by: string;
  /** Nama pelaku untuk ditampilkan. */
  byName: string;
  timestamp: string;
}

/** Item GET /api/admin/stocks/reorder-list. */
export interface StockReorderItemDto {
  /** Id varian. */
  id: string;
  /** Nama produk induk. */
  name: string;
  sku: string;
  imageUrl: string | null;
  inStock: number;
  /** = products.min_stock_alert. */
  reorderAt: number;
  status: StockReorderStatus;
}

/** Respons GET /api/admin/stocks/:sku/status. */
export interface StockVariantStatusDto {
  id: string;
  sku: string;
  /** "<produk> - <warna>" (tanpa warna: nama produk saja). */
  name: string;
  inStock: number;
}
