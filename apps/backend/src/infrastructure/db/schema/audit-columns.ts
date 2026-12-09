import { timestamp, varchar } from "drizzle-orm/pg-core";

/**
 * Kolom audit WAJIB di semua tabel domain (00 §5.2). Spread di setiap pgTable:
 *   export const products = pgTable("products", { id: ..., ...auditColumns }, ...)
 * Nilai *_by berformat actor string (00 §6), diisi helper di ../audit.ts.
 */
export const auditColumns = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  createdBy: varchar("created_by", { length: 320 }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  updatedBy: varchar("updated_by", { length: 320 }).notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedBy: varchar("deleted_by", { length: 320 }),
};
