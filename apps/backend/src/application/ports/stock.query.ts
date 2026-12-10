import type {
  StockActivitySource,
  StockMovementReason,
  StockReorderStatus,
  StockStatsDto,
} from "@khena/shared";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";

export interface StockActivityRow {
  id: string;
  reason: StockMovementReason;
  note: string | null;
  quantity: number;
  createdBy: string;
  createdAt: Date;
  sku: string;
  productName: string;
}

export interface StockReorderRow {
  variantId: string;
  sku: string;
  productName: string;
  /** Object key gambar pertama produk/varian; URL dibentuk use case lewat FileStorage. */
  imageKey: string | null;
  minAlert: number;
  stock: number;
  status: StockReorderStatus;
}

export interface StockVariantStatusRow {
  id: string;
  sku: string;
  productName: string;
  colorName: string | null;
  stock: number;
}

/**
 * Read model stok (laporan lintas tabel). Hanya membaca; penulisan ledger lewat StockRepository.
 */
export interface StockQuery {
  stats(): Promise<StockStatsDto>;
  listActivity(
    query: PageQuery & { source?: StockActivitySource },
  ): Promise<Paginated<StockActivityRow>>;
  listReorder(
    query: PageQuery & { status?: StockReorderStatus },
  ): Promise<Paginated<StockReorderRow>>;
  findVariantStatusBySku(sku: string): Promise<StockVariantStatusRow | null>;
}
