import type {
  DeliveryTimeSlot,
  OrderChannel,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "@khena/shared";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { auditColumns } from "./audit-columns";
import { auth_users } from "./auth-user";
import { productVariants } from "./catalog";
import { customers } from "./customer";
import { discounts } from "./discount";

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey(),
    invoiceNumber: varchar("invoice_number", { length: 30 }).notNull(),
    channel: varchar("channel", { length: 30 }).notNull().default("online").$type<OrderChannel>(),
    orderDate: timestamp("order_date", { withTimezone: true }).notNull(),
    status: varchar("status", { length: 30 }).notNull().$type<OrderStatus>(),
    paymentStatus: varchar("payment_status", { length: 30 }).notNull().$type<PaymentStatus>(),
    userId: text("user_id").references(() => auth_users.id, { onDelete: "set null" }),
    customerId: uuid("customer_id").references(() => customers.id),
    buyerName: varchar("buyer_name", { length: 255 }).notNull(),
    buyerEmail: varchar("buyer_email", { length: 320 }),
    buyerPhone: varchar("buyer_phone", { length: 20 }),
    shippingAddress: text("shipping_address"),
    shippingCity: varchar("shipping_city", { length: 100 }),
    shippingProvince: varchar("shipping_province", { length: 100 }),
    shippingPostalCode: varchar("shipping_postal_code", { length: 5 }),
    deliveryNotes: varchar("delivery_notes", { length: 500 }),
    courierCode: varchar("courier_code", { length: 30 }),
    courierService: varchar("courier_service", { length: 50 }),
    trackingNumber: varchar("tracking_number", { length: 100 }),
    subtotal: bigint("subtotal", { mode: "number" }).notNull(),
    shippingAmount: bigint("shipping_amount", { mode: "number" }).notNull(),
    discountId: uuid("discount_id").references(() => discounts.id),
    // Snapshot kode promo saat checkout.
    discountCode: varchar("discount_code", { length: 50 }),
    discountAmount: bigint("discount_amount", { mode: "number" }).notNull().default(0),
    total: bigint("total", { mode: "number" }).notNull(),
    paymentProvider: varchar("payment_provider", { length: 30 }),
    paymentToken: text("payment_token"),
    paymentUrl: text("payment_url"),
    paymentType: varchar("payment_type", { length: 50 }),
    paymentExpiresAt: timestamp("payment_expires_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: varchar("cancel_reason", { length: 200 }),
    adminNote: varchar("admin_note", { length: 1000 }),
    // Hanya hash (sha256) token pelacakan yang disimpan; token asli hanya dikirim sekali ke pembeli.
    trackingTokenHash: varchar("tracking_token_hash", { length: 64 }),
    // Kolom untuk kanal offline (order sales / POS / marketplace); null untuk order online.
    paymentMethod: varchar("payment_method", { length: 30 }).$type<PaymentMethod>(),
    cashierName: varchar("cashier_name", { length: 255 }),
    note: text("note"),
    marketplaceName: varchar("marketplace_name", { length: 50 }),
    deliveryDate: date("delivery_date", { mode: "string" }),
    deliveryTimeSlot: varchar("delivery_time_slot", { length: 30 }).$type<DeliveryTimeSlot>(),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("orders_invoice_number_unique")
      .on(t.invoiceNumber)
      .where(sql`${t.deletedAt} is null`),
    index("orders_user_id_idx").on(t.userId),
    index("orders_customer_id_idx").on(t.customerId),
    index("orders_discount_id_idx").on(t.discountId),
    index("orders_status_idx").on(t.status),
    index("orders_payment_status_idx").on(t.paymentStatus),
    index("orders_order_date_idx").on(t.orderDate),
    index("orders_deleted_at_idx").on(t.deletedAt),
    index("orders_channel_order_date_idx").on(t.channel, t.orderDate),
    index("orders_delivery_date_idx").on(t.deliveryDate).where(sql`${t.deliveryDate} is not null`),
    uniqueIndex("orders_marketplace_invoice_unique")
      .on(t.marketplaceName, t.invoiceNumber)
      .where(sql`${t.channel} = 'marketplace' and ${t.deletedAt} is null`),
  ],
);

/** Snapshot nama produk, warna, dan harga saat checkout: perubahan katalog tidak mengubah order. */
export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id),
    sku: varchar("sku", { length: 64 }).notNull(),
    productName: varchar("product_name", { length: 200 }).notNull(),
    colorName: varchar("color_name", { length: 60 }),
    unitPrice: bigint("unit_price", { mode: "number" }).notNull(),
    quantity: integer("quantity").notNull(),
    lineTotal: bigint("line_total", { mode: "number" }).notNull(),
    // Hanya order sales: null = tidak relevan. unit_cost = snapshot HPP varian saat order dibuat.
    isPacked: boolean("is_packed"),
    unitCost: bigint("unit_cost", { mode: "number" }),
    ...auditColumns,
  },
  (t) => [
    index("order_items_order_id_idx").on(t.orderId),
    index("order_items_variant_id_idx").on(t.variantId),
    index("order_items_deleted_at_idx").on(t.deletedAt),
  ],
);

export const invoiceSequences = pgTable(
  "invoice_sequences",
  {
    id: uuid("id").primaryKey(),
    prefix: varchar("prefix", { length: 10 }).notNull(),
    period: varchar("period", { length: 6 }).notNull(),
    lastNumber: integer("last_number").notNull(),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("invoice_sequences_prefix_period_unique")
      .on(t.prefix, t.period)
      .where(sql`${t.deletedAt} is null`),
  ],
);
