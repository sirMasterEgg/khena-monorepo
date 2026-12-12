import { describe, expect, it } from "bun:test";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import { InMemoryNotificationHub } from "../../infrastructure/notification/in-memory-notification-hub";
import { StreamNotificationsUseCase } from "./notification-use-cases";

function setup(pingIntervalMs: number, stopping?: AbortSignal) {
  const hub = new InMemoryNotificationHub(new InMemoryLogger());
  const stream = new StreamNotificationsUseCase({ subscriber: hub, pingIntervalMs, stopping });
  const abort = new AbortController();
  const open = () =>
    stream.execute({
      scope: {
        administratorId: "admin-1",
        permissions: ["order.read"],
        adminCreatedAt: new Date(0),
      },
      signal: abort.signal,
    });
  return { hub, abort, open };
}

describe("StreamNotificationsUseCase", () => {
  it("mengirim ping berkala selama tidak ada notifikasi", async () => {
    const s = setup(5);
    const events = (await s.open())[Symbol.asyncIterator]();
    for (let i = 0; i < 3; i += 1) {
      expect(await events.next()).toEqual({ done: false, value: { event: "ping" } });
    }
    s.abort.abort();
    expect((await events.next()).done).toBe(true);
    expect(s.hub.listenerCount()).toBe(0);
  });

  it("abort saat sedang menunggu langsung mengakhiri stream", async () => {
    const s = setup(60_000);
    const events = (await s.open())[Symbol.asyncIterator]();
    await events.next();
    const waiting = events.next();
    s.abort.abort();
    expect((await waiting).done).toBe(true);
    expect(s.hub.listenerCount()).toBe(0);
  });

  it("sinyal yang sudah abort tidak berlangganan", async () => {
    const s = setup(5);
    s.abort.abort();
    const events = (await s.open())[Symbol.asyncIterator]();
    expect((await events.next()).done).toBe(true);
    expect(s.hub.listenerCount()).toBe(0);
  });

  it("server yang akan berhenti mengakhiri stream yang sedang menunggu", async () => {
    const stopping = new AbortController();
    const s = setup(60_000, stopping.signal);
    const events = (await s.open())[Symbol.asyncIterator]();
    await events.next();
    const waiting = events.next();
    stopping.abort();
    expect((await waiting).done).toBe(true);
    expect(s.hub.listenerCount()).toBe(0);
  });
});
