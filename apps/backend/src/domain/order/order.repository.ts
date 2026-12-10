import type { OrderChannel, OrderSort, OrderStatus, PaymentStatus } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Order, OrderItem, OrderWithItems } from "./order";

export type NewOrder = Omit<Order, "createdAt" | "createdBy" | "updatedAt" | "updatedBy">;
export type NewOrderItem = OrderItem;

export type OrderPatch = Partial<
  Pick<
    Order,
    | "status"
    | "paymentStatus"
    | "trackingNumber"
    | "paymentToken"
    | "paymentUrl"
    | "paymentType"
    | "paidAt"
    | "cancelledAt"
    | "cancelReason"
    | "adminNote"
    | "deliveryDate"
    | "deliveryTimeSlot"
    | "deliveryNotes"
    | "note"
  >
>;

export interface OrderItemPatch {
  isPacked: boolean;
}

export interface MarketplaceChannelStats {
  marketplace: string;
  revenue: number;
  orders: number;
  /** Jumlah SKU berbeda yang terjual di marketplace ini. */
  skus: number;
}

export interface MarketplaceStatsRow {
  totalRevenue: number;
  totalOrders: number;
  uniqueSkus: number;
  channels: MarketplaceChannelStats[];
}

/** Filter jadwal pengiriman; semua tanggal `YYYY-MM-DD` (kalender Jakarta), batas inklusif. */
export interface DeliveryFilter {
  statuses: OrderStatus[];
  fromDay?: string;
  toDay?: string;
  /** delivery_date < beforeDay. */
  beforeDay?: string;
}

export interface OrderStatsRow {
  totalOrders: number;
  /** Σ total order non-cancelled yang sudah paid. */
  totalRevenue: number;
  countsByStatus: Record<OrderStatus, number>;
}

export interface OrderListRow {
  order: Order;
  itemCount: number;
}

export interface AdminOrderListQuery extends PageQuery {
  status?: OrderStatus;
  /** Beberapa status sekaligus (mis. awaiting_fulfillment = pending + processing). */
  statuses?: OrderStatus[];
  channel?: OrderChannel;
  /** Nama marketplace (lowercase), hanya bermakna untuk channel marketplace. */
  marketplaceName?: string;
  sort?: OrderSort;
  paymentStatus?: PaymentStatus;
  /** Cocokkan sebagian nomor invoice, nama, atau email pembeli. */
  search?: string;
  /** Inklusif. */
  dateFrom?: Date;
  dateTo?: Date;
}

/** Semua query baca hanya mengembalikan baris yang belum di-soft delete. */
export interface OrderRepository {
  create(order: NewOrder, items: NewOrderItem[], actor: Actor): Promise<OrderWithItems>;
  findById(id: string): Promise<OrderWithItems | null>;
  findByInvoice(invoiceNumber: string): Promise<OrderWithItems | null>;
  /** `select ... for update`: wajib di dalam transaksi. Dipakai webhook dan perubahan status. */
  findByInvoiceForUpdate(invoiceNumber: string): Promise<OrderWithItems | null>;
  findByIdForUpdate(id: string): Promise<OrderWithItems | null>;
  /** Urutan hasil sama dengan `ids` yang ditemukan; id yang tidak ada dilewati. */
  findByIds(ids: string[]): Promise<OrderWithItems[]>;
  stats(): Promise<OrderStatsRow>;
  marketplaceStats(): Promise<MarketplaceStatsRow>;
  findMarketplaceOrder(marketplaceName: string, invoiceNumber: string): Promise<Order | null>;
  /** Order dengan delivery_date terisi dan lolos filter, urut tanggal kirim lalu invoice. */
  listDeliveries(filter: DeliveryFilter): Promise<Order[]>;
  /** Soft delete order beserta item-nya. */
  softDelete(id: string, actor: Actor): Promise<void>;
  updateItem(itemId: string, patch: OrderItemPatch, actor: Actor): Promise<void>;
  listForAdmin(query: AdminOrderListQuery): Promise<Paginated<OrderListRow>>;
  listByUser(userId: string, query: PageQuery): Promise<Paginated<OrderListRow>>;
  listByCustomer(customerId: string, query: PageQuery): Promise<Paginated<OrderListRow>>;
  update(id: string, patch: OrderPatch, actor: Actor): Promise<Order>;
}

export interface InvoiceSequenceRepository {
  /** Nomor berikutnya untuk (prefix, period): atomik dan aman dipanggil bersamaan. */
  next(prefix: string, period: string, actor: Actor): Promise<number>;
}
