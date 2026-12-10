import type { PurchaseOrderStatus } from "@khena/shared";
import { sql } from "drizzle-orm";
import {
  bigint,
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
import { productVariants } from "./catalog";

export const suppliers = pgTable(
  "suppliers",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    contactPerson: varchar("contact_person", { length: 255 }),
    phone: varchar("phone", { length: 20 }),
    email: varchar("email", { length: 320 }),
    note: text("note"),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("suppliers_name_unique")
      .on(sql`lower(${t.name})`)
      .where(sql`${t.deletedAt} is null`),
    index("suppliers_deleted_at_idx").on(t.deletedAt),
  ],
);

export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    id: uuid("id").primaryKey(),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    invoiceNumber: varchar("invoice_number", { length: 30 }).notNull(),
    // Tanggal kalender (bukan waktu): disimpan dan dibaca sebagai string "YYYY-MM-DD".
    orderDate: date("order_date", { mode: "string" }).notNull(),
    expectedDeliveryDate: date("expected_delivery_date", { mode: "string" }),
    totalAmount: bigint("total_amount", { mode: "number" }).notNull().default(0),
    note: text("note"),
    status: varchar("status", { length: 30 }).notNull().$type<PurchaseOrderStatus>(),
    receivedAt: timestamp("received_at", { withTimezone: true }),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("purchase_orders_invoice_number_unique")
      .on(t.invoiceNumber)
      .where(sql`${t.deletedAt} is null`),
    index("purchase_orders_supplier_id_idx").on(t.supplierId),
    index("purchase_orders_status_idx").on(t.status),
    index("purchase_orders_order_date_idx").on(t.orderDate),
    index("purchase_orders_deleted_at_idx").on(t.deletedAt),
  ],
);

export const purchaseOrderItems = pgTable(
  "purchase_order_items",
  {
    id: uuid("id").primaryKey(),
    purchaseOrderId: uuid("purchase_order_id")
      .notNull()
      .references(() => purchaseOrders.id),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id),
    quantity: integer("quantity").notNull(),
    unitCost: bigint("unit_cost", { mode: "number" }).notNull(),
    ...auditColumns,
  },
  (t) => [
    index("purchase_order_items_po_id_idx").on(t.purchaseOrderId),
    index("purchase_order_items_variant_id_idx").on(t.variantId),
    index("purchase_order_items_deleted_at_idx").on(t.deletedAt),
  ],
);
