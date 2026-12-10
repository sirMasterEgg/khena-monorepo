import type {
  CreatePosOrderRequest,
  DeliveryDayDto,
  DeliveryStatsDto,
  ListEnvelope,
  LogMarketplaceOrderRequest,
  MarketplaceImportResultDto,
  MarketplaceOrderDto,
  MarketplaceStatsDto,
  OverdueDeliveryDto,
  PosOrderDto,
  VariantSearchItemDto,
} from "@khena/shared";
import type { CsvFile } from "./order-repository.port";

export interface PosRepository {
  searchVariants(search: string): Promise<VariantSearchItemDto[]>;
  create(body: CreatePosOrderRequest): Promise<PosOrderDto>;
}

export interface DeliveryRepository {
  stats(): Promise<DeliveryStatsDto>;
  /** `weekStart` = Senin `YYYY-MM-DD`; menghasilkan 7 hari Senin-Minggu. */
  week(weekStart: string): Promise<DeliveryDayDto[]>;
  overdue(): Promise<OverdueDeliveryDto[]>;
}

export interface MarketplaceOrderListQuery {
  page: number;
  limit: number;
  marketplace?: string;
}

export interface MarketplaceRepository {
  /** Pencarian varian untuk form catat order (permission marketplace.create, bukan pos.read). */
  searchVariants(search: string): Promise<VariantSearchItemDto[]>;
  stats(): Promise<MarketplaceStatsDto>;
  listOrders(query: MarketplaceOrderListQuery): Promise<ListEnvelope<MarketplaceOrderDto>>;
  log(body: LogMarketplaceOrderRequest): Promise<MarketplaceOrderDto>;
  remove(id: string): Promise<void>;
  importCsv(file: File): Promise<MarketplaceImportResultDto>;
  downloadTemplate(): Promise<CsvFile>;
}
