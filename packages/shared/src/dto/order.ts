import type {
  DeliveryTimeSlot,
  OrderChannel,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "../enums";
import type { AuditDto } from "./access";

export interface CheckoutItemInput {
  sku: string; // SKU VARIAN
  quantity: number;
}

export interface CheckoutRequest {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  province: string;
  postalCode: string;
  deliveryNotes?: string;
  /** Kode promo (opsional); dinormalisasi ke uppercase. */
  promoCode?: string;
  items: CheckoutItemInput[];
}

export interface ShippingQuoteRequest {
  postalCode: string;
  items: CheckoutItemInput[];
}

export interface ShippingQuoteDto {
  shippingCost: number;
  courierCode: string;
  courierService: string;
}

export interface CheckoutResultDto {
  orderId: string;
  invoiceNumber: string;
  subtotal: number;
  shippingAmount: number;
  /** Potongan promo (0 kalau tanpa promo). total = subtotal - discountAmount + shippingAmount. */
  discountAmount: number;
  total: number;
  paymentStatus: PaymentStatus;
  /** Halaman bayar Midtrans Snap. */
  redirectUrl: string;
  /** Hanya dikirim SEKALI. Disimpan webclient untuk melacak order guest. */
  trackingToken: string;
  paymentExpiresAt: string;
}

export interface OrderItemDto {
  id: string;
  sku: string;
  productName: string;
  colorName: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface ShippingAddressDto {
  recipientName: string;
  phone: string;
  address: string;
  city: string;
  province: string;
  postalCode: string;
  notes: string | null;
}

/** Status order untuk publik (guest via token). TANPA alamat & telepon. */
export interface TrackOrderDto {
  invoiceNumber: string;
  orderDate: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  subtotal: number;
  shippingAmount: number;
  discountAmount: number;
  total: number;
  trackingNumber: string | null;
  paidAt: string | null;
  /**
   * Link bayar ulang (halaman Snap) selama order masih `pending` + `unpaid` dan
   * `payment_expires_at` belum lewat; selain itu null. Untuk pembeli tamu yang
   * menutup halaman bayar sebelum selesai.
   */
  paymentUrl: string | null;
  items: OrderItemDto[];
}

/** Baris order untuk admin: ditambah gambar varian, status packing, dan snapshot HPP. */
export interface AdminOrderItemDto extends OrderItemDto {
  variantId: string;
  imageUrl: string | null;
  /** Hanya order sales: true/false. Null = tidak relevan (online, POS, marketplace). */
  isPacked: boolean | null;
  unitCost: number | null;
}

export interface AdminOrderStatsDto {
  totalRevenue: number;
  totalOrders: number;
  averageOrderValue: number;
  /** pending + processing. */
  awaitingFulfillment: number;
  total: {
    allOrders: number;
    awaitingFulfillment: number;
    pending: number;
    processing: number;
    shipped: number;
    completed: number;
    cancelled: number;
  };
}

export interface CreateManualOrderRequest {
  customerId: string;
  /** `YYYY-MM-DD`. */
  orderDate: string;
  items: CheckoutItemInput[];
  shipping?: { address: string; city: string; province: string; postalCode: string };
  /** Ongkir manual; kalau kosong dan `shipping.postalCode` ada, dihitung dari penyedia ongkir. */
  shippingAmount?: number;
  paymentMethod: PaymentMethod;
  deliveryDate?: string;
  deliveryTimeSlot?: DeliveryTimeSlot;
  deliveryNotes?: string;
  note?: string;
  promoCode?: string;
}

export interface UpdateOrderDetailsRequest {
  deliveryDate?: string | null;
  deliveryTimeSlot?: DeliveryTimeSlot | null;
  deliveryNotes?: string | null;
  note?: string | null;
  adminNote?: string | null;
}

export interface MarkOrderPackedRequest {
  itemId: string;
  isPacked: boolean;
}

export interface OrderCompanyDto {
  name: string;
  address: string;
  phone: string;
  email: string;
  zipCode: string;
}

/** Data cetak invoice; render dilakukan di frontend. */
export interface OrderInvoiceDto {
  invoiceNumber: string;
  orderDate: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  company: OrderCompanyDto;
  customer: { name: string; email: string | null; phone: string | null };
  shipping: { address: string; city: string; province: string; postalCode: string } | null;
  items: { sku: string; name: string; quantity: number; unitPrice: number; lineTotal: number }[];
  subtotal: number;
  shippingAmount: number;
  discountCode: string | null;
  discountAmount: number;
  total: number;
  /** Catatan pengiriman dari pembeli (K51). Catatan internal admin tidak pernah masuk dokumen ini. */
  deliveryNotes: string | null;
}

/** Data cetak label pengiriman. */
export interface OrderShippingLabelDto {
  invoiceNumber: string;
  orderDate: string;
  sender: OrderCompanyDto;
  recipient: {
    name: string;
    phone: string | null;
    address: string | null;
    city: string | null;
    province: string | null;
    postalCode: string | null;
  };
  courierCode: string | null;
  courierService: string | null;
  trackingNumber: string | null;
  deliveryNotes: string | null;
  items: { sku: string; name: string; quantity: number }[];
  totalItems: number;
  totalWeightGram: number;
}

/** Hasil pencarian varian untuk form order sales dan POS. */
export interface VariantSearchItemDto {
  variantId: string;
  sku: string;
  /** "Produk - Warna". */
  name: string;
  price: number;
  stock: number;
  imageUrl: string | null;
}

export interface MyOrderSummaryDto {
  invoiceNumber: string;
  orderDate: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  total: number;
  itemCount: number;
}

export interface MyOrderDetailDto extends TrackOrderDto {
  shipping: ShippingAddressDto;
}

export interface AdminOrderListItemDto {
  id: string;
  invoiceNumber: string;
  orderDate: string;
  channel: OrderChannel;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  buyerName: string;
  buyerEmail: string | null;
  total: number;
  itemCount: number;
  isGuest: boolean;
  marketplaceName: string | null;
  deliveryDate: string | null;
}

export interface AdminOrderDetailDto extends AuditDto {
  id: string;
  invoiceNumber: string;
  orderDate: string;
  channel: OrderChannel;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  buyer: { name: string; email: string | null; phone: string | null; userId: string | null };
  shipping: ShippingAddressDto;
  courierCode: string | null;
  courierService: string | null;
  trackingNumber: string | null;
  subtotal: number;
  shippingAmount: number;
  discountCode: string | null;
  discountAmount: number;
  total: number;
  paymentType: string | null;
  paymentExpiresAt: string | null;
  paidAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  adminNote: string | null;
  /** Hanya terisi untuk order offline (order sales / POS / marketplace). */
  paymentMethod: PaymentMethod | null;
  cashierName: string | null;
  note: string | null;
  marketplaceName: string | null;
  deliveryDate: string | null;
  deliveryTimeSlot: DeliveryTimeSlot | null;
  items: AdminOrderItemDto[];
}
