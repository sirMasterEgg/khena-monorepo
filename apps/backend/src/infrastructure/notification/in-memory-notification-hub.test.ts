import { describe, expect, it } from "bun:test";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import type { PublishedNotification } from "../../application/ports/notification-hub.port";
import { InMemoryNotificationHub } from "./in-memory-notification-hub";

const NOTIFICATION: PublishedNotification = {
  id: "n1",
  type: "stock_out",
  requiredPermission: "stock.read",
  title: "Out of stock",
  body: "Kursi (KRS-1) is out of stock",
  link: "/stocks",
  createdAt: new Date("2026-12-09T10:00:00.000Z"),
};

describe("InMemoryNotificationHub", () => {
  it("menyiarkan ke semua listener sampai berhenti berlangganan", () => {
    const hub = new InMemoryNotificationHub(new InMemoryLogger());
    const received: string[] = [];
    const stop = hub.subscribe((n) => received.push(`a:${n.id}`));
    hub.subscribe((n) => received.push(`b:${n.id}`));
    hub.publish(NOTIFICATION);
    stop();
    hub.publish(NOTIFICATION);
    expect(received).toEqual(["a:n1", "b:n1", "b:n1"]);
    expect(hub.listenerCount()).toBe(1);
  });

  it("listener yang melempar dicatat dan tidak menghentikan listener lain", () => {
    const logger = new InMemoryLogger();
    const hub = new InMemoryNotificationHub(logger);
    const received: string[] = [];
    hub.subscribe(() => {
      throw new Error("boom");
    });
    hub.subscribe((n) => received.push(n.id));
    expect(() => hub.publish(NOTIFICATION)).not.toThrow();
    expect(received).toEqual(["n1"]);
    expect(logger.logged.map((entry) => entry.level)).toEqual(["error"]);
  });
});
