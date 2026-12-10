import type {
  AdminOrderDetailDto,
  AdminOrderListItemDto,
  AdminOrderStatsDto,
  CheckoutItemInput,
  CreateManualOrderRequest,
  MarkOrderPackedRequest,
  OrderInvoiceDto,
  OrderShippingLabelDto,
  ShippingQuoteDto,
  UpdateOrderDetailsRequest,
  VariantSearchItemDto,
} from "@khena/shared";
import type {
  OrderListQuery,
  OrderRepository,
  UpdateOrderStatusInput,
} from "../../application/ports/order-repository.port";
import { getBlob, getData, getList, sendData } from "../http/api-client";

/** Nama file pada Content-Disposition `GET /admin/orders/bulk`. */
const EXPORT_FILENAME = "orders.csv";

export class HttpOrderRepository implements OrderRepository {
  list(query: OrderListQuery) {
    return getList<AdminOrderListItemDto>("/admin/orders", query);
  }
  stats() {
    return getData<AdminOrderStatsDto>("/admin/orders/stats");
  }
  get(id: string) {
    return getData<AdminOrderDetailDto>(`/admin/orders/${id}`);
  }
  updateStatus(id: string, input: UpdateOrderStatusInput) {
    return sendData<AdminOrderDetailDto>("patch", `/admin/orders/${id}/status`, input);
  }
  updateDetails(id: string, body: UpdateOrderDetailsRequest) {
    return sendData<AdminOrderDetailDto>("patch", `/admin/orders/${id}`, body);
  }
  markPacked(id: string, body: MarkOrderPackedRequest) {
    return sendData<AdminOrderDetailDto>("patch", `/admin/orders/${id}/mark-as-packed`, body);
  }
  async exportCsv(ids: string[]) {
    return {
      blob: await getBlob("/admin/orders/bulk", { ids: ids.join(",") }),
      filename: EXPORT_FILENAME,
    };
  }
  invoices(ids: string[]) {
    return getData<OrderInvoiceDto[]>("/admin/orders/invoice", { ids: ids.join(",") });
  }
  shippingLabels(ids: string[]) {
    return getData<OrderShippingLabelDto[]>("/admin/orders/shipping-label", {
      ids: ids.join(","),
    });
  }
  shippingCost(postalCode: string, items: CheckoutItemInput[]) {
    return getData<ShippingQuoteDto>("/admin/orders/shipping-cost", {
      postalCode,
      items: items.map((i) => `${i.sku}:${i.quantity}`).join(","),
    });
  }
  searchVariants(search: string) {
    return getData<VariantSearchItemDto[]>("/admin/orders/product-variants", {
      search: search || undefined,
    });
  }
  createManual(body: CreateManualOrderRequest) {
    return sendData<AdminOrderDetailDto>("post", "/admin/orders", body);
  }
}
