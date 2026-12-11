import type { AdminNotificationDto, NotificationSummaryDto } from "@khena/shared";
import type { NotificationRepository } from "../../application/ports/notification.port";
import { getData, getList, sendData } from "../http/api-client";

export class HttpNotificationRepository implements NotificationRepository {
  list(page: number, limit: number) {
    return getList<AdminNotificationDto>("/admin/notifications", { page, limit });
  }
  summary() {
    return getData<NotificationSummaryDto>("/admin/notifications/summary");
  }
  async markRead(id: string) {
    await sendData("post", `/admin/notifications/${id}/read`);
  }
  async markAllRead() {
    await sendData("post", "/admin/notifications/read-all");
  }
}
