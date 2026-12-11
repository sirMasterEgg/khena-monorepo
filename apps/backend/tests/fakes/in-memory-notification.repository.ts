import type { NewNotification } from "../../src/domain/notification/notification";
import type {
  AdminNotificationQuery,
  AdminNotificationRow,
  AdminNotificationScope,
  NotificationRepository,
} from "../../src/domain/notification/notification.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { offsetOf } from "../../src/domain/shared/pagination";

interface StoredNotification extends NewNotification {
  createdAt: Date;
  createdBy: string;
}

interface StoredRead {
  notificationId: string;
  administratorId: string;
  readAt: Date;
  createdBy: string;
}

export class InMemoryNotificationRepository implements NotificationRepository {
  readonly rows: StoredNotification[] = [];
  readonly reads: StoredRead[] = [];
  /** Waktu pembuatan baris berikutnya; test menggantinya untuk menguji jendela tampil. */
  createdAt = new Date("2026-12-09T09:00:00.000Z");

  async create(notification: NewNotification, actor: Actor) {
    this.rows.push({
      ...notification,
      createdAt: this.createdAt,
      createdBy: actorToAuditString(actor),
    });
  }

  private visible(scope: AdminNotificationScope): StoredNotification[] {
    return this.rows
      .filter(
        (row) =>
          scope.permissions.includes(row.requiredPermission) &&
          row.createdAt >= scope.adminCreatedAt &&
          row.createdAt >= scope.since,
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  private readOf(notificationId: string, administratorId: string) {
    return this.reads.find(
      (r) => r.notificationId === notificationId && r.administratorId === administratorId,
    );
  }

  async listForAdmin(query: AdminNotificationQuery) {
    const all = this.visible(query);
    const items: AdminNotificationRow[] = all
      .slice(offsetOf(query), offsetOf(query) + query.limit)
      .map(({ id, type, title, body, link, createdAt }) => ({
        id,
        type,
        title,
        body,
        link,
        createdAt,
        readAt: this.readOf(id, query.administratorId)?.readAt ?? null,
      }));
    return { items, total: all.length };
  }

  async countUnread(scope: AdminNotificationScope) {
    return this.visible(scope).filter((row) => !this.readOf(row.id, scope.administratorId)).length;
  }

  async markRead(id: string, scope: AdminNotificationScope, now: Date, actor: Actor) {
    if (!this.visible(scope).some((row) => row.id === id)) return null;
    const existing = this.readOf(id, scope.administratorId);
    if (existing) return { readAt: existing.readAt };
    this.reads.push({
      notificationId: id,
      administratorId: scope.administratorId,
      readAt: now,
      createdBy: actorToAuditString(actor),
    });
    return { readAt: now };
  }

  async markAllRead(scope: AdminNotificationScope, now: Date, actor: Actor) {
    const unread = this.visible(scope).filter((row) => !this.readOf(row.id, scope.administratorId));
    for (const row of unread) await this.markRead(row.id, scope, now, actor);
    return unread.length;
  }
}
