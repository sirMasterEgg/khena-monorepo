import type { NotificationType } from "../enums";

/** Satu notifikasi milik admin yang sedang login (daftar dan event SSE). */
export interface AdminNotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  /** Path halaman webadmin yang dibuka saat notifikasi diklik. */
  link: string;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationSummaryDto {
  unread: number;
}
