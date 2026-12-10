import type { DashboardGroupBy, OrderChannel, OrderStatus } from "@khena/shared";

/** Rentang instan: `from` inklusif, `to` eksklusif (awal hari Jakarta setelah tanggal akhir). */
export interface InstantRange {
  from: Date;
  to: Date;
}

export interface SalesBucketRow {
  /** `YYYY-MM-DD` menurut kalender Jakarta (hari / Senin minggu / tanggal 1 bulan). */
  period: string;
  revenue: number;
  orders: number;
}

export interface RecentOrderRow {
  id: string;
  invoiceNumber: string;
  orderDate: Date;
  buyerName: string;
  total: number;
  status: OrderStatus;
  channel: OrderChannel;
}

export interface TopProductRow {
  variantId: string;
  sku: string;
  productName: string;
  colorName: string | null;
  quantitySold: number;
  revenue: number;
  /** Object key gambar pertama; URL dibentuk use case lewat FileStorage. */
  imageKey: string | null;
}

export interface PendingOrderRow {
  id: string;
  invoiceNumber: string;
  orderDate: Date;
  buyerName: string;
  total: number;
  status: OrderStatus;
  channel: OrderChannel;
}

export interface UnreadMessageRow {
  id: string;
  name: string;
  email: string;
  subject: string;
  createdAt: Date;
}

export interface DraftProductRow {
  id: string;
  name: string;
  baseSku: string;
  updatedAt: Date;
}

export interface BucketRows<T> {
  total: number;
  rows: T[];
}

/**
 * Read model dashboard (agregat lintas tabel). Hanya membaca. "Pendapatan" = hanya order
 * `completed` (mengikuti backend lama); order dihitung menurut `order_date`.
 */
export interface DashboardQuery {
  summary(range: InstantRange): Promise<{ totalRevenue: number; totalOrders: number }>;
  /** Hanya bucket yang ada datanya; bucket kosong diisi use case. */
  salesOverview(range: InstantRange, groupBy: DashboardGroupBy): Promise<SalesBucketRow[]>;
  /** Order terbaru semua status dari kanal yang perlu ditindaklanjuti (bukan POS/marketplace). */
  recentOrders(range: InstantRange, limit: number): Promise<RecentOrderRow[]>;
  topProducts(range: InstantRange, limit: number): Promise<TopProductRow[]>;
  newCustomers(range: InstantRange): Promise<number>;
  contactMessages(range: InstantRange): Promise<number>;
  /** Order `pending` + `processing`, yang paling lama menunggu dulu. */
  ordersAwaitingAction(limit: number): Promise<BucketRows<PendingOrderRow>>;
  unreadMessages(limit: number): Promise<BucketRows<UnreadMessageRow>>;
  draftProducts(limit: number): Promise<BucketRows<DraftProductRow>>;
}
