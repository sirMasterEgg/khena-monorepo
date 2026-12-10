import { sql } from "drizzle-orm";
import {
  bigint,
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

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull(),
    // Statistik cache: diisi saat order berubah menjadi completed (tidak ada backfill).
    totalOrder: integer("total_order").notNull().default(0),
    lifetimeValue: bigint("lifetime_value", { mode: "number" }).notNull().default(0),
    lastOrderAt: timestamp("last_order_at", { withTimezone: true }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull(),
    internalNotes: text("internal_notes"),
    // Tautan opsional ke akun website; internal, tidak pernah diekspos.
    userId: text("user_id").references(() => auth_users.id),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("customers_email_unique").on(t.email).where(sql`${t.deletedAt} is null`),
    uniqueIndex("customers_phone_unique").on(t.phone).where(sql`${t.deletedAt} is null`),
    // Pengaman terakhir kalau dua checkout paralel sama-sama menautkan satu akun.
    uniqueIndex("customers_user_id_unique")
      .on(t.userId)
      .where(sql`${t.deletedAt} is null and ${t.userId} is not null`),
  ],
);
