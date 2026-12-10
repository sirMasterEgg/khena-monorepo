import type { PurchaseOrderStatus } from "../enums";
import type { AuditDto } from "./access";

export interface SupplierDto extends AuditDto {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  note: string | null;
}

/** Body POST /api/admin/suppliers. Email disimpan lowercase. */
export interface CreateSupplierRequest {
  name: string;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  note?: string | null;
}

/** Body PATCH /api/admin/suppliers/:id. Field nullable boleh dikosongkan dengan null. */
export type UpdateSupplierRequest = Partial<CreateSupplierRequest>;

export interface PurchaseOrderItemInput {
  variantId: string;
  /** 1–100000. */
  quantity: number;
  /** Harga modal per unit (rupiah, ≥ 0). */
  unitCost: number;
}

/** Body POST /api/admin/purchase-orders (status awal `ordered`). Tanggal `YYYY-MM-DD`. */
export interface CreatePurchaseOrderRequest {
  supplierId: string;
  orderDate: string;
  expectedDeliveryDate?: string | null;
  note?: string | null;
  products: PurchaseOrderItemInput[];
}

/** Body POST /api/admin/purchase-orders/draft: sama, tetapi `products` boleh kosong/tidak ada. */
export interface CreatePurchaseOrderDraftRequest
  extends Omit<CreatePurchaseOrderRequest, "products"> {
  products?: PurchaseOrderItemInput[];
}

/**
 * Body PATCH /api/admin/purchase-orders/:id. `status` mengubah status (transisi: draft→ordered|cancelled,
 * ordered→received|cancelled). Field isi hanya boleh dikirim saat PO `draft`/`ordered`.
 * `products` mengganti SELURUH item.
 */
export interface UpdatePurchaseOrderRequest {
  supplierId?: string;
  orderDate?: string;
  expectedDeliveryDate?: string | null;
  note?: string | null;
  status?: PurchaseOrderStatus;
  products?: PurchaseOrderItemInput[];
}

export interface PurchaseOrderListItemDto {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  orderDate: string;
  expectedDeliveryDate: string | null;
  totalItems: number;
  totalAmount: number;
  status: PurchaseOrderStatus;
}

export interface PurchaseOrderItemDto {
  variantId: string;
  sku: string;
  productName: string;
  colorName: string | null;
  quantity: number;
  unitCost: number;
  subtotal: number;
}

export interface PurchaseOrderDto extends AuditDto {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  orderDate: string;
  expectedDeliveryDate: string | null;
  status: PurchaseOrderStatus;
  totalAmount: number;
  note: string | null;
  receivedAt: string | null;
  products: PurchaseOrderItemDto[];
}

/** Respons GET /api/admin/purchase-orders/stats. */
export interface PurchaseOrderStatsDto {
  /** Jumlah PO berstatus `ordered`. */
  onOrder: number;
  /** Σ total PO berstatus `ordered`. */
  onOrderValue: number;
  totalSuppliers: number;
}
