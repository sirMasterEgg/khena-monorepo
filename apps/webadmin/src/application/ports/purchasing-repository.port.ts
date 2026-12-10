import type {
  CreatePurchaseOrderDraftRequest,
  CreatePurchaseOrderRequest,
  CreateSupplierRequest,
  ListEnvelope,
  PurchaseOrderDto,
  PurchaseOrderListItemDto,
  PurchaseOrderStatsDto,
  PurchaseOrderStatus,
  SupplierDto,
  UpdatePurchaseOrderRequest,
  UpdateSupplierRequest,
} from "@khena/shared";

export interface SupplierListQuery {
  page: number;
  limit: number;
  search?: string;
}

export interface SupplierRepository {
  list(query: SupplierListQuery): Promise<ListEnvelope<SupplierDto>>;
  get(id: string): Promise<SupplierDto>;
  create(body: CreateSupplierRequest): Promise<SupplierDto>;
  update(id: string, body: UpdateSupplierRequest): Promise<SupplierDto>;
  remove(id: string): Promise<void>;
}

export interface PurchaseOrderListQuery {
  page: number;
  limit: number;
  search?: string;
  status?: PurchaseOrderStatus;
}

export interface PurchaseOrderRepository {
  list(query: PurchaseOrderListQuery): Promise<ListEnvelope<PurchaseOrderListItemDto>>;
  stats(): Promise<PurchaseOrderStatsDto>;
  get(id: string): Promise<PurchaseOrderDto>;
  create(body: CreatePurchaseOrderRequest): Promise<PurchaseOrderDto>;
  createDraft(body: CreatePurchaseOrderDraftRequest): Promise<PurchaseOrderDto>;
  update(id: string, body: UpdatePurchaseOrderRequest): Promise<PurchaseOrderDto>;
  remove(id: string): Promise<void>;
}
