import type { AdminNotificationDto, NotificationSummaryDto, PermissionCode } from "@khena/shared";
import { NOTIFICATION_WINDOW_DAYS } from "../../domain/notification/notification";
import type {
  AdminNotificationRow,
  AdminNotificationScope,
  NotificationRepository,
} from "../../domain/notification/notification.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import type { Clock } from "../ports/clock.port";
import type { NotificationSubscriber, PublishedNotification } from "../ports/notification-hub.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

/** Admin yang sedang login, diambil dari sesinya. */
export interface NotificationViewer {
  administratorId: string;
  permissions: PermissionCode[];
  adminCreatedAt: Date;
}

interface NotificationDeps {
  notifications: NotificationRepository;
  clock: Clock;
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const STREAM_PING_INTERVAL_MS = 25_000;

function scopeOf(viewer: NotificationViewer, now: Date): AdminNotificationScope {
  return {
    administratorId: viewer.administratorId,
    permissions: viewer.permissions,
    adminCreatedAt: viewer.adminCreatedAt,
    since: new Date(now.getTime() - NOTIFICATION_WINDOW_DAYS * DAY_MS),
  };
}

export class ListNotificationsUseCase
  implements UseCase<NotificationViewer & PageQuery, Paginated<AdminNotificationRow>>
{
  readonly name = "notification.notification.list";
  constructor(private readonly deps: NotificationDeps) {}

  async execute(input: NotificationViewer & PageQuery) {
    const { page, limit } = input;
    const result = await this.deps.notifications.listForAdmin({
      ...scopeOf(input, this.deps.clock.now()),
      page,
      limit,
    });
    return { ...result, page, limit };
  }
}

export class NotificationSummaryUseCase
  implements UseCase<NotificationViewer, NotificationSummaryDto>
{
  readonly name = "notification.notification.summary";
  constructor(private readonly deps: NotificationDeps) {}

  async execute(input: NotificationViewer) {
    const scope = scopeOf(input, this.deps.clock.now());
    return { unread: await this.deps.notifications.countUnread(scope) };
  }
}

export class MarkNotificationReadUseCase
  implements UseCase<{ viewer: NotificationViewer; id: string }, { id: string; readAt: Date }>
{
  readonly name = "notification.notification.mark_read";
  constructor(private readonly deps: NotificationDeps) {}

  async execute(input: { viewer: NotificationViewer; id: string }, ctx: ActionContext) {
    const now = this.deps.clock.now();
    const read = await this.deps.notifications.markRead(
      input.id,
      scopeOf(input.viewer, now),
      now,
      ctx.actor,
    );
    if (!read) throw new NotFoundError("notification not found");
    return { id: input.id, readAt: read.readAt };
  }
}

export class MarkAllNotificationsReadUseCase
  implements UseCase<NotificationViewer, { updated: number }>
{
  readonly name = "notification.notification.mark_all_read";
  constructor(private readonly deps: NotificationDeps) {}

  async execute(input: NotificationViewer, ctx: ActionContext) {
    const now = this.deps.clock.now();
    return {
      updated: await this.deps.notifications.markAllRead(scopeOf(input, now), now, ctx.actor),
    };
  }
}

export type NotificationStreamEvent =
  | { event: "notification"; data: AdminNotificationDto }
  | { event: "ping" };

export interface StreamNotificationsInput {
  scope: NotificationViewer;
  signal: AbortSignal;
}

function toStreamDto(notification: PublishedNotification): AdminNotificationDto {
  return {
    id: notification.id,
    type: notification.type,
    title: notification.title,
    body: notification.body,
    link: notification.link,
    createdAt: notification.createdAt.toISOString(),
    readAt: null,
  };
}

export class StreamNotificationsUseCase
  implements UseCase<StreamNotificationsInput, AsyncIterable<NotificationStreamEvent>>
{
  readonly name = "notification.notification.stream";

  constructor(
    private readonly deps: {
      subscriber: NotificationSubscriber;
      /** Server akan berhenti: semua stream diakhiri supaya shutdown tidak menggantung. */
      stopping?: AbortSignal;
      pingIntervalMs?: number;
    },
  ) {}

  async execute(input: StreamNotificationsInput) {
    return this.events(input);
  }

  private async *events({
    scope,
    signal: disconnected,
  }: StreamNotificationsInput): AsyncGenerator<NotificationStreamEvent> {
    const signal = this.deps.stopping
      ? AbortSignal.any([disconnected, this.deps.stopping])
      : disconnected;
    if (signal.aborted) return;
    const interval = this.deps.pingIntervalMs ?? STREAM_PING_INTERVAL_MS;
    const queue: AdminNotificationDto[] = [];
    let wake = () => {};
    const unsubscribe = this.deps.subscriber.subscribe((notification) => {
      if (!scope.permissions.includes(notification.requiredPermission)) return;
      queue.push(toStreamDto(notification));
      wake();
    });
    // Klien putus atau server berhenti: lepas langganan saat itu juga (generator yang tertahan di `yield` bisa tidak
    // pernah dilanjutkan lagi) dan bangunkan penantian supaya loop selesai.
    const stop = () => {
      unsubscribe();
      wake();
    };
    signal.addEventListener("abort", stop, { once: true });
    try {
      // Event pertama: klien tahu koneksinya terbuka.
      yield { event: "ping" };
      while (!signal.aborted) {
        const next = queue.shift();
        if (next) {
          yield { event: "notification", data: next };
          continue;
        }
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, interval);
          wake = () => {
            clearTimeout(timer);
            resolve();
          };
        });
        if (!signal.aborted && queue.length === 0) yield { event: "ping" };
      }
    } finally {
      signal.removeEventListener("abort", stop);
      unsubscribe();
    }
  }
}
