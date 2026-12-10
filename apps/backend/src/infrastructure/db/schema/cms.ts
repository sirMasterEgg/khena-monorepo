import type { PageStatus } from "@khena/shared";
import { sql } from "drizzle-orm";
import { jsonb, pgTable, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { auditColumns } from "./audit-columns";

/**
 * Konten CMS halaman statis storefront, dipecah per section. `data` mengikuti PageContentMap;
 * gambar/file di dalamnya disimpan sebagai penanda `storage:<objectKey>`.
 */
export const pages = pgTable(
  "pages",
  {
    id: uuid("id").primaryKey(),
    page: varchar("page", { length: 50 }).notNull(),
    section: varchar("section", { length: 50 }).notNull(),
    data: jsonb("data").notNull(),
    status: varchar("status", { length: 30 }).notNull().$type<PageStatus>(),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("pages_page_section_unique")
      .on(t.page, t.section)
      .where(sql`${t.deletedAt} is null`),
  ],
);
