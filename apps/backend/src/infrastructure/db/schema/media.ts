import type { MediaStatus, MediaType } from "@khena/shared";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { auditColumns } from "./audit-columns";

export const folders = pgTable(
  "folders",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    parentId: uuid("parent_id").references((): AnyPgColumn => folders.id),
    path: text("path").notNull(),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("folders_parent_name_unique")
      .on(sql`coalesce(${t.parentId}, '00000000-0000-0000-0000-000000000000'::uuid)`, t.name)
      .where(sql`${t.deletedAt} is null`),
    uniqueIndex("folders_path_unique").on(t.path).where(sql`${t.deletedAt} is null`),
    index("folders_parent_id_idx").on(t.parentId),
  ],
);

export const media = pgTable(
  "media",
  {
    id: uuid("id").primaryKey(),
    folderId: uuid("folder_id").references(() => folders.id),
    name: varchar("name", { length: 255 }).notNull(),
    originalName: varchar("original_name", { length: 255 }),
    type: varchar("type", { length: 30 }).notNull().$type<MediaType>(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    extension: varchar("extension", { length: 10 }),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    objectKey: text("object_key").notNull(),
    width: integer("width"),
    height: integer("height"),
    altText: text("alt_text"),
    status: varchar("status", { length: 30 }).notNull().default("pending").$type<MediaStatus>(),
    uploadId: varchar("upload_id", { length: 255 }),
    ...auditColumns,
  },
  (t) => [
    index("media_folder_id_idx").on(t.folderId),
    uniqueIndex("media_object_key_unique").on(t.objectKey).where(sql`${t.deletedAt} is null`),
  ],
);
