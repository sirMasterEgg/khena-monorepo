import type {
  StockActivityItemDto,
  StockAdjustmentRequest,
  StockAdjustmentResultDto,
  StockBulkAdjustmentResultDto,
  StockReorderItemDto,
  StockStatsDto,
  StockVariantStatusDto,
} from "@khena/shared";
import type {
  CsvFile,
  StockActivityQuery,
  StockReorderQuery,
  StockRepository,
} from "../../application/ports/stock-repository.port";
import { getBlob, getData, getList, sendData } from "../http/api-client";

/** Nama file pada Content-Disposition `GET /admin/stocks/bulk-adjustments/example`. */
const EXAMPLE_FILENAME = "stock-adjustments-example.csv";

export class HttpStockRepository implements StockRepository {
  stats() {
    return getData<StockStatsDto>("/admin/stocks/stats");
  }
  activity(query: StockActivityQuery) {
    return getList<StockActivityItemDto>("/admin/stocks/adjustments/activity", query);
  }
  reorderList(query: StockReorderQuery) {
    return getList<StockReorderItemDto>("/admin/stocks/reorder-list", query);
  }
  skuStatus(sku: string) {
    // SKU bisa mengandung spasi/karakter aneh, jadi wajib di-encode.
    return getData<StockVariantStatusDto>(`/admin/stocks/${encodeURIComponent(sku)}/status`);
  }
  adjust(body: StockAdjustmentRequest) {
    return sendData<StockAdjustmentResultDto>("post", "/admin/stocks/adjustments", body);
  }
  bulkAdjust(file: File) {
    const form = new FormData();
    form.append("file", file);
    return sendData<StockBulkAdjustmentResultDto>("post", "/admin/stocks/bulk-adjustments", form);
  }
  async downloadExample(): Promise<CsvFile> {
    return {
      blob: await getBlob("/admin/stocks/bulk-adjustments/example"),
      filename: EXAMPLE_FILENAME,
    };
  }
}
