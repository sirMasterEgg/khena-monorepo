import type {
  NotificationPublisher,
  PublishedNotification,
} from "../../application/ports/notification-hub.port";
import type { Repositories, UnitOfWork } from "../../application/ports/unit-of-work.port";
import type { Db } from "./client";
import { createRepositories } from "./repositories";

export class DrizzleUnitOfWork implements UnitOfWork {
  constructor(
    private readonly db: Db,
    private readonly publisher: NotificationPublisher,
  ) {}

  async run<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    const created: PublishedNotification[] = [];
    const result = await this.db.transaction((tx) =>
      work(createRepositories(tx, { onNotificationCreated: (n) => created.push(n) })),
    );
    // Hanya setelah commit: kalau transaksi rollback, baris ini tidak pernah tercapai.
    for (const notification of created) this.publisher.publish(notification);
    return result;
  }
}
