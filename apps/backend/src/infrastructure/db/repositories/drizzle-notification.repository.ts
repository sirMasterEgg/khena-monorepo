import { and, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import type { PublishedNotification } from "../../../application/ports/notification-hub.port";
import type { NewNotification } from "../../../domain/notification/notification";
import type {
  AdminNotificationQuery,
  AdminNotificationScope,
  NotificationRepository,
} from "../../../domain/notification/notification.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf } from "../../../domain/shared/pagination";
import { UuidV7IdGenerator } from "../../system/uuid-v7-id-generator";
import { auditInsert } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, notDeleted } from "../query-helpers";
import { notificationReads, notifications } from "../schema";

/** Satu INSERT dibatasi supaya "mark all" tidak melampaui batas parameter Postgres. */
const READ_BATCH_SIZE = 1000;

export class DrizzleNotificationRepository implements NotificationRepository {
  private readonly ids = new UuidV7IdGenerator();

  constructor(
    private readonly db: DbExecutor,
    private readonly onCreated?: (notification: PublishedNotification) => void,
  ) {}

  async create(notification: NewNotification, actor: Actor) {
    const audit = auditInsert(actor);
    await this.db.insert(notifications).values({ ...notification, ...audit });
    this.onCreated?.({ ...notification, createdAt: audit.createdAt });
  }

  async listForAdmin(query: AdminNotificationQuery) {
    const [items, [counted]] = await Promise.all([
      this.db
        .select({
          id: notifications.id,
          type: notifications.type,
          title: notifications.title,
          body: notifications.body,
          link: notifications.link,
          createdAt: notifications.createdAt,
          readAt: notificationReads.readAt,
        })
        .from(notifications)
        .leftJoin(notificationReads, this.readBy(query.administratorId))
        .where(this.visible(query))
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(notifications).where(this.visible(query)),
    ]);
    return { items, total: counted?.total ?? 0 };
  }

  async countUnread(scope: AdminNotificationScope) {
    const [counted] = await this.db
      .select({ total: countAll })
      .from(notifications)
      .leftJoin(notificationReads, this.readBy(scope.administratorId))
      .where(and(this.visible(scope), isNull(notificationReads.id)));
    return counted?.total ?? 0;
  }

  async markRead(id: string, scope: AdminNotificationScope, now: Date, actor: Actor) {
    const [found] = await this.db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.id, id), this.visible(scope)));
    if (!found) return null;
    await this.insertReads([id], scope.administratorId, now, actor);
    const [read] = await this.db
      .select({ readAt: notificationReads.readAt })
      .from(notificationReads)
      .where(
        and(
          eq(notificationReads.notificationId, id),
          eq(notificationReads.administratorId, scope.administratorId),
          notDeleted(notificationReads),
        ),
      );
    return read ?? null;
  }

  async markAllRead(scope: AdminNotificationScope, now: Date, actor: Actor) {
    const unread = await this.db
      .select({ id: notifications.id })
      .from(notifications)
      .leftJoin(notificationReads, this.readBy(scope.administratorId))
      .where(and(this.visible(scope), isNull(notificationReads.id)));
    return this.insertReads(
      unread.map((row) => row.id),
      scope.administratorId,
      now,
      actor,
    );
  }

  private visible(scope: AdminNotificationScope) {
    return and(
      notDeleted(notifications),
      inArray(notifications.requiredPermission, scope.permissions),
      gte(notifications.createdAt, scope.adminCreatedAt),
      gte(notifications.createdAt, scope.since),
    );
  }

  private readBy(administratorId: string) {
    return and(
      eq(notificationReads.notificationId, notifications.id),
      eq(notificationReads.administratorId, administratorId),
      notDeleted(notificationReads),
    );
  }

  /** Yang sudah dibaca dilewati (unique per notifikasi + admin), jadi waktu baca pertama bertahan. */
  private async insertReads(
    notificationIds: string[],
    administratorId: string,
    readAt: Date,
    actor: Actor,
  ): Promise<number> {
    const audit = auditInsert(actor);
    let inserted = 0;
    for (let start = 0; start < notificationIds.length; start += READ_BATCH_SIZE) {
      const rows = await this.db
        .insert(notificationReads)
        .values(
          notificationIds.slice(start, start + READ_BATCH_SIZE).map((notificationId) => ({
            id: this.ids.next(),
            notificationId,
            administratorId,
            readAt,
            ...audit,
          })),
        )
        .onConflictDoNothing()
        .returning({ id: notificationReads.id });
      inserted += rows.length;
    }
    return inserted;
  }
}
