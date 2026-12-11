import type { AppLogger } from "../../application/ports/logger.port";
import type {
  NotificationPublisher,
  NotificationSubscriber,
  PublishedNotification,
} from "../../application/ports/notification-hub.port";

type Listener = (notification: PublishedNotification) => void;

/**
 * Penyiar di memori proses (K38: backend satu instance). Multi-instance nanti cukup mengganti
 * adapter ini, mis. dengan Postgres LISTEN/NOTIFY.
 */
export class InMemoryNotificationHub implements NotificationPublisher, NotificationSubscriber {
  private readonly listeners = new Set<Listener>();

  constructor(private readonly logger: AppLogger) {}

  publish(notification: PublishedNotification): void {
    // Dipanggil setelah commit: error satu listener tidak boleh menggagalkan aksi atau listener lain.
    for (const listener of this.listeners) {
      try {
        listener(notification);
      } catch (err) {
        this.logger.error({ type: "error", err }, "notification listener failed");
      }
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  listenerCount(): number {
    return this.listeners.size;
  }
}
