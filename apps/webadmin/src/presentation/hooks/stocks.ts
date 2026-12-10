import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  StockActivityQuery,
  StockReorderQuery,
} from "../../application/ports/stock-repository.port";
import {
  type AdjustStockInput,
  adjustStock,
  downloadStockExample,
  getStockSkuStatus,
  getStockStats,
  importStockCsv,
  listStockActivity,
  listStockReorder,
} from "../../application/stock/stock.use-cases";
import { container } from "../../container";

export function useStockStats() {
  return useQuery({
    queryKey: ["stocks", "stats"],
    queryFn: () => getStockStats(container.stocks),
  });
}

export function useStockActivity(query: StockActivityQuery, enabled = true) {
  return useQuery({
    queryKey: ["stocks", "activity", query],
    queryFn: () => listStockActivity(container.stocks, query),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useStockReorder(query: StockReorderQuery) {
  return useQuery({
    queryKey: ["stocks", "reorder-list", query],
    queryFn: () => listStockReorder(container.stocks, query),
    placeholderData: keepPreviousData,
  });
}

/** SKU tidak ketemu dibalas 404: jangan diulang (retry: false). */
export function useStockSkuStatus(sku: string) {
  return useQuery({
    queryKey: ["stocks", "sku-status", sku],
    queryFn: () => getStockSkuStatus(container.stocks, sku),
    enabled: sku.length > 0,
    retry: false,
  });
}

export function useAdjustStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AdjustStockInput) => adjustStock(container.stocks, input),
    meta: { action: "stock.stock.adjust" },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["stocks"] });
      qc.invalidateQueries({ queryKey: ["products"] });
    },
  });
}

export function useImportStockCsv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => importStockCsv(container.stocks, file),
    meta: { action: "stock.stock.bulk_adjust" },
    onSuccess: (data) => {
      if (data.successCount > 0) {
        qc.invalidateQueries({ queryKey: ["stocks"] });
        qc.invalidateQueries({ queryKey: ["products"] });
      }
    },
  });
}

export function useDownloadStockExample() {
  return useMutation({
    mutationFn: () => downloadStockExample(container.stocks),
    meta: { action: "stock.stock.download_example" },
  });
}
