import type { PageStatus } from "@khena/shared";
import { sql } from "drizzle-orm";
import {
  bigint,
  index,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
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

/** File Pages yang sedang/sudah diunggah bertahap tetapi belum dipakai section (K71). */
export const pageUploads = pgTable(
  "page_uploads",
  {
    id: uuid("id").primaryKey(),
    objectKey: varchar("object_key", { length: 500 }).notNull(),
    /** Id multipart milik storage; panjangnya tidak dijamin penyedia. */
    uploadId: text("upload_id").notNull(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    status: varchar("status", { length: 30 }).notNull().$type<"pending" | "ready">(),
    ...auditColumns,
  },
  (t) => [index("page_uploads_deleted_at_idx").on(t.deletedAt)],
);
