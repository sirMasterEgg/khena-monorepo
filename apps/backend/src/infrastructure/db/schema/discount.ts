import type { DiscountStatus, DiscountTarget, DiscountType } from "@khena/shared";
import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { auditColumns } from "./audit-columns";

export const discounts = pgTable(
  "discounts",
  {
    id: uuid("id").primaryKey(),
    // Disimpan uppercase dan ter-trim.
    code: varchar("code", { length: 50 }).notNull(),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true }).notNull(),
    // null = tanpa batas pemakaian.
    usageLimit: integer("usage_limit"),
    // Toggle manual admin. scheduled/expired dihitung dari tanggal, tidak disimpan.
    status: varchar("status", { length: 30 }).notNull().$type<DiscountStatus>(),
    discountType: varchar("discount_type", { length: 30 }).notNull().$type<DiscountType>(),
    discountValue: integer("discount_value").notNull(),
    appliesToType: varchar("applies_to_type", { length: 30 }).notNull().$type<DiscountTarget>(),
    // Tanpa FK: tabel tujuan bergantung pada applies_to_type. Integritas dijaga use case.
    appliesToId: uuid("applies_to_id"),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("discounts_code_unique").on(t.code).where(sql`${t.deletedAt} is null`),
    index("discounts_applies_to_idx").on(t.appliesToType, t.appliesToId),
  ],
);
