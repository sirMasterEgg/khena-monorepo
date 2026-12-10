import type { StockAdjustmentType } from "@khena/shared";
import type {
  StockActivityQuery,
  StockReorderQuery,
  StockRepository,
} from "../ports/stock-repository.port";

export const getStockStats = (repo: StockRepository) => repo.stats();
export const listStockActivity = (repo: StockRepository, query: StockActivityQuery) =>
  repo.activity(query);
export const listStockReorder = (repo: StockRepository, query: StockReorderQuery) =>
  repo.reorderList(query);
export const getStockSkuStatus = (repo: StockRepository, sku: string) => repo.skuStatus(sku);
export const importStockCsv = (repo: StockRepository, file: File) => repo.bulkAdjust(file);
export const downloadStockExample = (repo: StockRepository) => repo.downloadExample();

export interface AdjustStockInput {
  sku: string;
  /** Arah dari toggle UI: "in" -> increase, "out" -> decrease. */
  action: "in" | "out";
  /** Selalu positif; arah ditentukan `action`. */
  quantity: number;
  reason?: string;
}

export function adjustStock(repo: StockRepository, input: AdjustStockInput) {
  const adjustmentType: StockAdjustmentType = input.action === "out" ? "decrease" : "increase";
  return repo.adjust({
    sku: input.sku,
    adjustmentType,
    quantity: input.quantity,
    reason: input.reason,
  });
}
