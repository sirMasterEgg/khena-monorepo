import type { AdminNotificationDto } from "@khena/shared";
import type { NotificationRepository, NotificationStream } from "../ports/notification.port";

export const listNotifications = (repo: NotificationRepository, page: number, limit: number) =>
  repo.list(page, limit);

export const getNotificationSummary = (repo: NotificationRepository) => repo.summary();

export const markNotificationRead = (repo: NotificationRepository, id: string) => repo.markRead(id);

export const markAllNotificationsRead = (repo: NotificationRepository) => repo.markAllRead();

export const connectNotificationStream = (
  stream: NotificationStream,
  onNotification: (notification: AdminNotificationDto) => void,
) => stream.connect(onNotification);
