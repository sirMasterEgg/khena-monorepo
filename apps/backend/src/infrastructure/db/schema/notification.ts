import type { NotificationType } from "@khena/shared";
import { sql } from "drizzle-orm";
import { index, pgTable, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { administrators } from "./access";
import { auditColumns } from "./audit-columns";

/** Notifikasi admin (K38). Penerimanya ditentukan `required_permission`, bukan baris per admin. */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey(),
    type: varchar("type", { length: 30 }).notNull().$type<NotificationType>(),
    requiredPermission: varchar("required_permission", { length: 100 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    body: varchar("body", { length: 500 }).notNull(),
    link: varchar("link", { length: 500 }).notNull(),
    ...auditColumns,
  },
  (t) => [
    index("notifications_created_at_idx").on(t.createdAt),
    index("notifications_permission_created_idx").on(t.requiredPermission, t.createdAt),
    index("notifications_deleted_at_idx").on(t.deletedAt),
  ],
);

/** Status "sudah dibaca" per admin. */
export const notificationReads = pgTable(
  "notification_reads",
  {
    id: uuid("id").primaryKey(),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => notifications.id),
    administratorId: uuid("administrator_id")
      .notNull()
      .references(() => administrators.id),
    readAt: timestamp("read_at", { withTimezone: true }).notNull(),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("notification_reads_notification_admin_unique")
      .on(t.notificationId, t.administratorId)
      .where(sql`${t.deletedAt} is null`),
    index("notification_reads_administrator_idx").on(t.administratorId),
  ],
);
