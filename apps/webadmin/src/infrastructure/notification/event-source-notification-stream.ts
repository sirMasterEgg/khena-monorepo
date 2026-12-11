import type { AdminNotificationDto } from "@khena/shared";
import type { NotificationStream } from "../../application/ports/notification.port";
import { env } from "../config/env";

export class EventSourceNotificationStream implements NotificationStream {
  connect(onNotification: (notification: AdminNotificationDto) => void) {
    // EventSource menyambung ulang sendiri saat jaringan putus; respons 401/204 menghentikannya.
    const source = new EventSource(`${env.apiBaseUrl}/api/admin/notifications/stream`, {
      withCredentials: true,
    });
    source.addEventListener("notification", (event: MessageEvent<string>) => {
      onNotification(JSON.parse(event.data) as AdminNotificationDto);
    });
    return () => source.close();
  }
}
