import type { NotificationType, PermissionCode } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { PageQuery } from "../shared/pagination";
import type { NewNotification } from "./notification";

/** Batas pandang satu admin: yang boleh ia lihat dan hitung. */
export interface AdminNotificationScope {
  administratorId: string;
  permissions: PermissionCode[];
  /** Notifikasi sebelum akun admin dibuat tidak ditampilkan. */
  adminCreatedAt: Date;
  /** Awal jendela tampil (sekarang − NOTIFICATION_WINDOW_DAYS). */
  since: Date;
}

export type AdminNotificationQuery = AdminNotificationScope & PageQuery;

export interface AdminNotificationRow {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string;
  createdAt: Date;
  readAt: Date | null;
}

export interface NotificationRepository {
  create(notification: NewNotification, actor: Actor): Promise<void>;
  /** Terbaru dulu. */
  listForAdmin(
    query: AdminNotificationQuery,
  ): Promise<{ items: AdminNotificationRow[]; total: number }>;
  countUnread(scope: AdminNotificationScope): Promise<number>;
  /** null kalau tidak terlihat oleh admin ini (scope). Yang sudah dibaca mempertahankan readAt lama. */
  markRead(
    id: string,
    scope: AdminNotificationScope,
    now: Date,
    actor: Actor,
  ): Promise<{ readAt: Date } | null>;
  /** Mengembalikan jumlah notifikasi yang baru ditandai dibaca. */
  markAllRead(scope: AdminNotificationScope, now: Date, actor: Actor): Promise<number>;
}
