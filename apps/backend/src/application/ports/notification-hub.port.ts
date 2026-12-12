import type { NewNotification } from "../../domain/notification/notification";

export interface PublishedNotification extends NewNotification {
  createdAt: Date;
}

export interface NotificationPublisher {
  publish(notification: PublishedNotification): void;
}

export interface NotificationSubscriber {
  /** Mengembalikan fungsi berhenti berlangganan. */
  subscribe(listener: (notification: PublishedNotification) => void): () => void;
}
