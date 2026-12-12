import type { AdminNotificationDto, ListEnvelope, NotificationSummaryDto } from "@khena/shared";

export interface NotificationRepository {
  list(page: number, limit: number): Promise<ListEnvelope<AdminNotificationDto>>;
  summary(): Promise<NotificationSummaryDto>;
  markRead(id: string): Promise<void>;
  markAllRead(): Promise<void>;
}

export interface NotificationStream {
  /** Mengembalikan fungsi untuk memutus koneksi. */
  connect(onNotification: (notification: AdminNotificationDto) => void): () => void;
}
