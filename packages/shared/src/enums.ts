/**
 * Nilai status yang sah. Disimpan sebagai varchar di DB, dijaga di domain backend,
 * dan dipakai frontend untuk label/filter. Urutan array = urutan tampilan.
 */

export const CATEGORY_STATUSES = ["draft", "published"] as const;
export type CategoryStatus = (typeof CATEGORY_STATUSES)[number];

export const PRODUCT_STATUSES = ["draft", "published", "scheduled", "archived"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const COLLECTION_STATUSES = ["draft", "published"] as const;
export type CollectionStatus = (typeof COLLECTION_STATUSES)[number];

export const MEDIA_TYPES = ["image", "video", "audio", "document"] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export const MEDIA_STATUSES = ["pending", "ready"] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];

export const VARIANT_VISIBILITIES = ["visible", "hidden"] as const;
export type VariantVisibility = (typeof VARIANT_VISIBILITIES)[number];

export const ORDER_STATUSES = [
  "pending",
  "processing",
  "shipped",
  "completed",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ["unpaid", "paid", "expired", "failed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const STOCK_MOVEMENT_REASONS = [
  "initial", // stok awal saat varian dibuat
  "adjustment", // penyesuaian manual admin
  "order", // dipotong saat checkout
  "order_cancel", // dikembalikan saat order dibatalkan / pembayaran gagal
  "purchase_order", // stok masuk saat purchase order diterima (13)
  "pos", // dipotong oleh transaksi POS (15)
  "order_sales", // dipotong oleh order sales (15)
  "marketplace", // dipotong oleh order marketplace (15)
  "marketplace_cancel", // dikembalikan saat order marketplace dihapus (15)
  "order_sales_cancel", // dikembalikan saat order sales dibatalkan (15)
] as const;
export type StockMovementReason = (typeof STOCK_MOVEMENT_REASONS)[number];

/** Kanal penjualan sebuah order. */
export const ORDER_CHANNELS = ["online", "order_sales", "pos", "marketplace"] as const;
export type OrderChannel = (typeof ORDER_CHANNELS)[number];

/** Status publikasi section CMS. */
export const PAGE_STATUSES = ["draft", "published"] as const;
export type PageStatus = (typeof PAGE_STATUSES)[number];

/** Kombinasi page + section yang dikenal CMS (sama dengan `PageContentMap`). */
export const PAGE_SECTIONS = {
  home: ["mainHero", "bottomHero", "craftmanship", "signatureCollection", "designedForLife"],
  faq: ["items"],
  care: ["items"],
  shipping: ["items"],
  returns: ["items"],
  assembly: ["manuals"],
  contract: ["projects"],
  catalogue: ["file"],
} as const satisfies Record<string, readonly string[]>;

/** Urutan list order admin. */
export const ORDER_SORTS = ["newest", "oldest", "total"] as const;
export type OrderSort = (typeof ORDER_SORTS)[number];

/** Filter status list order: status asli + "awaiting_fulfillment" (pending + processing). */
export const ORDER_STATUS_FILTERS = [...ORDER_STATUSES, "awaiting_fulfillment"] as const;
export type OrderStatusFilter = (typeof ORDER_STATUS_FILTERS)[number];

/** Metode bayar untuk order offline (order sales / POS). */
export const PAYMENT_METHODS = ["cash", "transfer", "debit", "credit", "qris"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Slot waktu pengiriman order sales. */
export const DELIVERY_TIME_SLOTS = ["morning", "afternoon", "evening"] as const;
export type DeliveryTimeSlot = (typeof DELIVERY_TIME_SLOTS)[number];

export const PURCHASE_ORDER_STATUSES = ["draft", "ordered", "received", "cancelled"] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

/** Segmen customer, dihitung saat dibaca (tidak disimpan). */
export const CUSTOMER_SEGMENTS = ["vip", "loyal", "new", "regular"] as const;
export type CustomerSegment = (typeof CUSTOMER_SEGMENTS)[number];

/** Filter segmen di list customer ("regular" tidak bisa difilter, sama dengan backend lama). */
export const CUSTOMER_SEGMENT_FILTERS = ["vip", "loyal", "new", "all"] as const;
export type CustomerSegmentFilter = (typeof CUSTOMER_SEGMENT_FILTERS)[number];

export const CUSTOMER_SORTS = ["ltv", "totalOrder", "lastOrderAt", "joinedAt", "name"] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];

export const DISCOUNT_TYPES = ["percentage", "fixed_amount", "free_shipping"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

/** Empat pertama = sasaran scope (tanpa applies_to_id), empat terakhir = entitas (applies_to_id wajib). */
export const DISCOUNT_TARGETS = [
  "all_products",
  "vip_customer",
  "newsletter_subscribers",
  "orders_over_10_million",
  "collection",
  "product",
  "category",
  "customer",
] as const;
export type DiscountTarget = (typeof DISCOUNT_TARGETS)[number];

/** Status yang disimpan. */
export const DISCOUNT_STATUSES = ["active", "inactive"] as const;
export type DiscountStatus = (typeof DISCOUNT_STATUSES)[number];

/** Status yang tampil/bisa difilter: scheduled dan expired dihitung dari tanggal saat dibaca. */
export const DISCOUNT_DISPLAY_STATUSES = ["active", "inactive", "scheduled", "expired"] as const;
export type DiscountDisplayStatus = (typeof DISCOUNT_DISPLAY_STATUSES)[number];

/** Status lowongan; hanya `open` yang tampil di halaman karier publik. */
export const JOB_STATUSES = ["open", "closed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

/** Granularitas bucket grafik penjualan. */
export const DASHBOARD_GROUPS = ["day", "week", "month"] as const;
export type DashboardGroupBy = (typeof DASHBOARD_GROUPS)[number];

/** Jenis notifikasi admin (K38). */
export const NOTIFICATION_TYPES = [
  "order_paid",
  "inquiry_received",
  "application_received",
  "stock_low",
  "stock_out",
  "lead_received",
  "newsletter_subscribed",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
