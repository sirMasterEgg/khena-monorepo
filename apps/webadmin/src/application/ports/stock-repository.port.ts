import type {
  ListEnvelope,
  StockActivityItemDto,
  StockActivitySource,
  StockAdjustmentRequest,
  StockAdjustmentResultDto,
  StockBulkAdjustmentResultDto,
  StockReorderItemDto,
  StockReorderStatus,
  StockStatsDto,
  StockVariantStatusDto,
} from "@khena/shared";

export interface CsvFile {
  blob: Blob;
  filename: string;
}

export interface StockActivityQuery {
  page: number;
  limit: number;
  source?: StockActivitySource;
}

export interface StockReorderQuery {
  page: number;
  limit: number;
  status?: StockReorderStatus;
}

export interface StockRepository {
  stats(): Promise<StockStatsDto>;
  activity(query: StockActivityQuery): Promise<ListEnvelope<StockActivityItemDto>>;
  reorderList(query: StockReorderQuery): Promise<ListEnvelope<StockReorderItemDto>>;
  skuStatus(sku: string): Promise<StockVariantStatusDto>;
  adjust(body: StockAdjustmentRequest): Promise<StockAdjustmentResultDto>;
  bulkAdjust(file: File): Promise<StockBulkAdjustmentResultDto>;
  downloadExample(): Promise<CsvFile>;
}
