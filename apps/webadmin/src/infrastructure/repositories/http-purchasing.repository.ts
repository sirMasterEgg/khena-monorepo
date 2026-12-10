import type {
  CreatePurchaseOrderDraftRequest,
  CreatePurchaseOrderRequest,
  CreateSupplierRequest,
  PurchaseOrderDto,
  PurchaseOrderListItemDto,
  PurchaseOrderStatsDto,
  SupplierDto,
  UpdatePurchaseOrderRequest,
  UpdateSupplierRequest,
} from "@khena/shared";
import type {
  PurchaseOrderListQuery,
  PurchaseOrderRepository,
  SupplierListQuery,
  SupplierRepository,
} from "../../application/ports/purchasing-repository.port";
import { getData, getList, sendData } from "../http/api-client";

export class HttpSupplierRepository implements SupplierRepository {
  list(query: SupplierListQuery) {
    return getList<SupplierDto>("/admin/suppliers", query);
  }
  get(id: string) {
    return getData<SupplierDto>(`/admin/suppliers/${id}`);
  }
  create(body: CreateSupplierRequest) {
    return sendData<SupplierDto>("post", "/admin/suppliers", body);
  }
  update(id: string, body: UpdateSupplierRequest) {
    return sendData<SupplierDto>("patch", `/admin/suppliers/${id}`, body);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/suppliers/${id}`);
  }
}

export class HttpPurchaseOrderRepository implements PurchaseOrderRepository {
  list(query: PurchaseOrderListQuery) {
    return getList<PurchaseOrderListItemDto>("/admin/purchase-orders", query);
  }
  stats() {
    return getData<PurchaseOrderStatsDto>("/admin/purchase-orders/stats");
  }
  get(id: string) {
    return getData<PurchaseOrderDto>(`/admin/purchase-orders/${id}`);
  }
  create(body: CreatePurchaseOrderRequest) {
    return sendData<PurchaseOrderDto>("post", "/admin/purchase-orders", body);
  }
  createDraft(body: CreatePurchaseOrderDraftRequest) {
    return sendData<PurchaseOrderDto>("post", "/admin/purchase-orders/draft", body);
  }
  update(id: string, body: UpdatePurchaseOrderRequest) {
    return sendData<PurchaseOrderDto>("patch", `/admin/purchase-orders/${id}`, body);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/purchase-orders/${id}`);
  }
}
