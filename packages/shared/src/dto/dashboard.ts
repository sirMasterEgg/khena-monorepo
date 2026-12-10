import type { DashboardGroupBy, OrderChannel, OrderStatus } from "../enums";

/** Rentang yang benar-benar dipakai (inklusif, `YYYY-MM-DD`, kalender Asia/Jakarta). */
export interface DashboardPeriodDto {
  startDate: string;
  endDate: string;
  groupBy: DashboardGroupBy;
}

/** Satu bucket grafik penjualan. Bucket tanpa penjualan tetap ada dengan nilai 0. */
export interface DashboardSalesPointDto {
  /** `YYYY-MM-DD`: harinya (day), Senin minggunya (week), atau tanggal 1 bulannya (month). */
  period: string;
  revenue: number;
  orders: number;
}

export interface DashboardRecentOrderDto {
  id: string;
  invoiceNumber: string;
  orderDate: string;
  customerName: string | null;
  total: number;
  status: OrderStatus;
  /** Nama field mengikuti kontrak lama (`createdVia`); nilainya sama dengan `channel` order. */
  createdVia: OrderChannel;
}

export interface DashboardTopProductDto {
  /** ID varian (bukan produk induk), nama field mengikuti kontrak lama. */
  detailProductId: string;
  sku: string;
  productName: string;
  colorName: string | null;
  quantitySold: number;
  revenue: number;
  /** Gambar pertama varian/produk; null bila belum ada. */
  imageUrl: string | null;
}

export interface DashboardStockItemDto {
  detailProductId: string;
  sku: string;
  productName: string;
  quantity: number;
  minStockAlert: number | null;
  imageUrl: string | null;
}

/** Hitungan kondisi terkini; TIDAK mengikuti filter tanggal. */
export interface DashboardPendingCountsDto {
  /** Order `pending` + `processing`. */
  orderAwaitingFulfillment: number;
  outOfStockProducts: number;
  lowStockProducts: number;
  unreadMessages: number;
  draftProducts: number;
}

export interface DashboardDto {
  period: DashboardPeriodDto;
  /** Hanya order berstatus `completed` pada periode. */
  totalRevenue: number;
  totalOrders: number;
  totalNewCustomers: number;
  /** SEMUA pesan masuk pada periode, bukan hanya yang belum dibaca. */
  totalContactMessages: number;
  salesOverview: DashboardSalesPointDto[];
  recentOrders: DashboardRecentOrderDto[];
  topProducts: DashboardTopProductDto[];
  pendingTasks: DashboardPendingCountsDto;
}

/** `total` = jumlah sebenarnya, bukan `items.length`. */
export interface PendingBucketDto<T> {
  total: number;
  items: T[];
}

export interface PendingOrderDto {
  id: string;
  invoiceNumber: string;
  orderDate: string;
  customerName: string | null;
  total: number;
  /** `pending` = perlu diproses, `processing` = perlu dikirim. */
  status: OrderStatus;
}

export interface PendingMessageDto {
  id: string;
  name: string;
  email: string;
  subject: string;
  createdAt: string;
}

export interface PendingDraftProductDto {
  id: string;
  name: string;
  baseSku: string;
  updatedAt: string;
}

export interface DashboardPendingDto {
  orderAwaitingAction: PendingBucketDto<PendingOrderDto>;
  outOfStockProducts: PendingBucketDto<DashboardStockItemDto>;
  lowStockProducts: PendingBucketDto<DashboardStockItemDto>;
  unreadMessages: PendingBucketDto<PendingMessageDto>;
  draftProducts: PendingBucketDto<PendingDraftProductDto>;
}
