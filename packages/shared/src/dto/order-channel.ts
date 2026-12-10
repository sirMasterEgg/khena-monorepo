import type { OrderStatus, PaymentMethod } from "../enums";
import type { CheckoutItemInput } from "./order";

// ----- POS -----

export interface CreatePosOrderRequest {
  customerId?: string;
  items: CheckoutItemInput[];
  paymentMethod: PaymentMethod;
  /** Default: identitas admin yang login. */
  cashierName?: string;
  note?: string;
  promoCode?: string;
}

export interface PosOrderDto {
  id: string;
  invoiceNumber: string;
  orderDate: string;
  customer: { id: string; name: string } | null;
  paymentMethod: PaymentMethod;
  cashierName: string;
  subtotal: number;
  discountCode: string | null;
  discountAmount: number;
  total: number;
  items: { sku: string; name: string; quantity: number; unitPrice: number; lineTotal: number }[];
}

// ----- Delivery -----

export interface DeliveryStatsDto {
  /** Pengiriman minggu ini (Senin-Minggu) yang belum selesai/dibatalkan. */
  thisWeek: number;
  overdue: number;
}

export interface DeliveryItemDto {
  id: string;
  invoiceNumber: string;
  status: OrderStatus;
  customer: { id: string | null; name: string; phone: string | null };
  shippingDetail: {
    address: string | null;
    city: string | null;
    province: string | null;
    zipCode: string | null;
    timeSlot: string | null;
    notes: string | null;
    trackingNumber: string | null;
  };
}

export interface DeliveryDayDto {
  /** `YYYY-MM-DD`. */
  date: string;
  /** Nama hari berbahasa Inggris, mis. "Monday". */
  dayName: string;
  deliveries: DeliveryItemDto[];
}

export interface OverdueDeliveryDto extends DeliveryItemDto {
  deliveryDate: string;
  daysOverdue: number;
}

// ----- Marketplace -----

export interface LogMarketplaceOrderRequest {
  marketplace: string;
  /** `YYYY-MM-DD`. */
  date: string;
  orderId: string;
  buyerName: string;
  items: { variantSku: string; quantity: number; revenue: number }[];
}

export interface MarketplaceOrderDto {
  id: string;
  marketplace: string;
  orderId: string;
  buyerName: string;
  orderDate: string;
  total: number;
  items: { sku: string; name: string; quantity: number; unitPrice: number; revenue: number }[];
}

export interface MarketplaceStatsDto {
  totalRevenue: number;
  totalOrders: number;
  uniqueSkus: number;
  channels: { marketplace: string; revenue: number; orders: number; skus: number }[];
}

export interface MarketplaceImportRowResultDto {
  /** Nomor baris data CSV (baris pertama setelah header = 1). */
  row: number;
  orderId: string;
  variantSku: string;
  status: "success" | "failed";
  error?: string;
}

export interface MarketplaceImportResultDto {
  total: number;
  successCount: number;
  failedCount: number;
  results: MarketplaceImportRowResultDto[];
}
