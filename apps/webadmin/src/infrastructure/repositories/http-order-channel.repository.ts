import type {
  CreatePosOrderRequest,
  DeliveryDayDto,
  DeliveryStatsDto,
  LogMarketplaceOrderRequest,
  MarketplaceImportResultDto,
  MarketplaceOrderDto,
  MarketplaceStatsDto,
  OverdueDeliveryDto,
  PosOrderDto,
  VariantSearchItemDto,
} from "@khena/shared";
import type {
  DeliveryRepository,
  MarketplaceOrderListQuery,
  MarketplaceRepository,
  PosRepository,
} from "../../application/ports/order-channel-repository.port";
import { getBlob, getData, getList, sendData } from "../http/api-client";

/** Nama file pada Content-Disposition `GET /admin/marketplace/template`. */
const TEMPLATE_FILENAME = "marketplace-orders-template.csv";

export class HttpPosRepository implements PosRepository {
  searchVariants(search: string) {
    return getData<VariantSearchItemDto[]>("/admin/pos/product-variants", {
      search: search || undefined,
    });
  }
  create(body: CreatePosOrderRequest) {
    return sendData<PosOrderDto>("post", "/admin/pos", body);
  }
}

export class HttpDeliveryRepository implements DeliveryRepository {
  stats() {
    return getData<DeliveryStatsDto>("/admin/deliveries/stats");
  }
  week(weekStart: string) {
    return getData<DeliveryDayDto[]>("/admin/deliveries", { weekStart });
  }
  overdue() {
    return getData<OverdueDeliveryDto[]>("/admin/deliveries/overdue");
  }
}

export class HttpMarketplaceRepository implements MarketplaceRepository {
  searchVariants(search: string) {
    return getData<VariantSearchItemDto[]>("/admin/marketplace/product-variants", {
      search: search || undefined,
    });
  }
  stats() {
    return getData<MarketplaceStatsDto>("/admin/marketplace/stats");
  }
  listOrders(query: MarketplaceOrderListQuery) {
    return getList<MarketplaceOrderDto>("/admin/marketplace/orders", query);
  }
  log(body: LogMarketplaceOrderRequest) {
    return sendData<MarketplaceOrderDto>("post", "/admin/marketplace/log", body);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/marketplace/orders/${id}`);
  }
  importCsv(file: File) {
    const form = new FormData();
    form.append("file", file);
    return sendData<MarketplaceImportResultDto>("post", "/admin/marketplace/import", form);
  }
  async downloadTemplate() {
    return { blob: await getBlob("/admin/marketplace/template"), filename: TEMPLATE_FILENAME };
  }
}
