import type { PurchaseOrderStatus } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type {
  PurchaseOrder,
  PurchaseOrderLineInput,
  PurchaseOrderWithItems,
} from "./purchase-order";

export interface NewPurchaseOrder {
  id: string;
  supplierId: string;
  invoiceNumber: string;
  orderDate: string;
  expectedDeliveryDate: string | null;
  totalAmount: number;
  note: string | null;
  status: PurchaseOrderStatus;
}

export interface NewPurchaseOrderItem extends PurchaseOrderLineInput {
  id: string;
}

export interface PurchaseOrderPatch {
  supplierId?: string;
  orderDate?: string;
  expectedDeliveryDate?: string | null;
  totalAmount?: number;
  note?: string | null;
  status?: PurchaseOrderStatus;
  receivedAt?: Date | null;
}

export interface PurchaseOrderListRow extends PurchaseOrder {
  totalItems: number;
}

export interface PurchaseOrderListQuery extends PageQuery {
  search?: string;
  status?: PurchaseOrderStatus;
}

export interface PurchaseOrderRepository {
  create(
    order: NewPurchaseOrder,
    items: NewPurchaseOrderItem[],
    actor: Actor,
  ): Promise<PurchaseOrderWithItems>;
  findById(id: string): Promise<PurchaseOrderWithItems | null>;
  /**
   * `select ... for update` baris PO: dua PATCH `received` bersamaan berjalan berurutan, sehingga
   * hanya satu yang melihat status `ordered` (stok tidak bertambah dua kali).
   */
  lockById(id: string): Promise<PurchaseOrderWithItems | null>;
  update(id: string, patch: PurchaseOrderPatch, actor: Actor): Promise<void>;
  /** Mengganti seluruh item: yang lama di-soft delete, yang baru di-insert. */
  replaceItems(id: string, items: NewPurchaseOrderItem[], actor: Actor): Promise<void>;
  /** Soft delete PO beserta item-itemnya. */
  softDelete(id: string, actor: Actor): Promise<void>;
  list(query: PurchaseOrderListQuery): Promise<Paginated<PurchaseOrderListRow>>;
  stats(): Promise<{ onOrder: number; onOrderValue: number }>;
  /** Jumlah PO (belum dihapus) milik supplier; dipakai untuk memblokir hapus supplier. */
  countBySupplier(supplierId: string): Promise<number>;
}
