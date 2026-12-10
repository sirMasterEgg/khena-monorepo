import { sql } from "drizzle-orm";
import { index, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { auditColumns } from "./audit-columns";
import { auth_users } from "./auth-user";
import { products } from "./catalog";

/** Produk yang disimpan user website. Soft delete: menghapus lalu menyimpan lagi membuat baris baru. */
export const wishlists = pgTable(
  "wishlists",
  {
    id: uuid("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => auth_users.id),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("wishlists_user_product_unique")
      .on(t.userId, t.productId)
      .where(sql`${t.deletedAt} is null`),
    index("wishlists_user_idx").on(t.userId),
  ],
);
