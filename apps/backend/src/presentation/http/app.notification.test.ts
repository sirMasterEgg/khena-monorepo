import { describe, expect, it } from "bun:test";
import type { NotificationType, PermissionCode } from "@khena/shared";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { NOTIFICATION_PERMISSION } from "../../domain/notification/notification";
import { createApp } from "./app";

interface Json {
  data?: unknown;
  meta?: { total: number; limit: number };
  error?: { code: string; message: string };
}

const BASE = "http://localhost/api/admin/notifications";
const DAY = 24 * 60 * 60 * 1000;

function notification(type: NotificationType, body: string) {
  return {
    id: crypto.randomUUID(),
    type,
    requiredPermission: NOTIFICATION_PERMISSION[type],
    title: "Judul",
    body,
    link: "/orders/1",
  };
}

function setup(permissions: PermissionCode[] = ["order.read"]) {
  const container = createTestContainer();
  const app = createApp(container);
  const admin = signInAdmin(container, permissions);
  const { access, clock, notificationHub } = container.fakes;
  const now = clock.now().getTime();

  /** Simpan notifikasi dengan waktu pembuatan tertentu (default: satu jam lalu). */
  const seed = async (
    type: NotificationType,
    body: string,
    createdAt = new Date(now - 3600_000),
  ) => {
    const row = notification(type, body);
    access.notifications.createdAt = createdAt;
    await access.notifications.create(row, { kind: "system" });
    return row;
  };
  const call = async (method: string, path: string, headers?: Record<string, string>) => {
    const res = await app.handle(
      new Request(`${BASE}${path}`, {
        method,
        headers: headers ?? (method === "GET" ? admin.read : admin.write),
      }),
    );
    return { res, body: (await res.json()) as Json };
  };
  const unread = async () => (await call("GET", "/summary")).body.data;
  return { app, admin, access, clock, container, notificationHub, now, seed, call, unread };
}

/** Membaca potongan stream berikutnya sebagai teks. */
function chunkReader(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("response tanpa body");
  const decoder = new TextDecoder();
  return async () => {
    const { value, done } = await reader.read();
    if (done) return null;
    return typeof value === "string" ? value : decoder.decode(value);
  };
}

describe("notifikasi admin: daftar dan status baca", () => {
  it("hanya yang permission-nya dimiliki, dibuat setelah akun admin, dan berumur ≤ 30 hari", async () => {
    const s = setup(["order.read", "stock.read"]);
    // Akun admin dibuat 40 hari lalu, supaya batas umur 30 hari bisa diuji terpisah.
    s.access.store.at.setTime(s.now - 40 * DAY);
    await s.seed("order_paid", "terlihat", new Date(s.now - 2 * DAY));
    await s.seed("stock_out", "terlihat juga");
    await s.seed("inquiry_received", "tanpa permission");
    await s.seed("order_paid", "terlalu lama", new Date(s.now - 31 * DAY));

    const { res, body } = await s.call("GET", "/");
    expect(res.status).toBe(200);
    expect(body.meta).toMatchObject({ total: 2, limit: 20 });
    expect(body.data).toEqual([
      expect.objectContaining({ body: "terlihat juga", type: "stock_out", readAt: null }),
      expect.objectContaining({ body: "terlihat", type: "order_paid", readAt: null }),
    ]);
    expect(await s.unread()).toEqual({ unread: 2 });
  });

  it("notifikasi sebelum akun admin dibuat tidak terlihat", async () => {
    const s = setup();
    s.access.store.at.setTime(s.now - DAY);
    await s.seed("order_paid", "sebelum akun", new Date(s.now - 2 * DAY));
    await s.seed("order_paid", "sesudah akun");
    const { body } = await s.call("GET", "/");
    expect((body.data as { body: string }[]).map((n) => n.body)).toEqual(["sesudah akun"]);
  });

  it("limit maksimum 50", async () => {
    const s = setup();
    expect((await s.call("GET", "/?limit=50")).res.status).toBe(200);
    expect((await s.call("GET", "/?limit=51")).res.status).toBe(422);
  });

  it("mark read idempoten; yang tidak terlihat 404; read-all menghabiskan sisanya", async () => {
    const s = setup();
    const first = await s.seed("order_paid", "satu");
    await s.seed("order_paid", "dua");
    const hidden = await s.seed("inquiry_received", "tidak terlihat");
    const readAt = s.clock.now().toISOString();

    const read = await s.call("POST", `/${first.id}/read`);
    expect(read.body.data).toEqual({ id: first.id, readAt });
    s.clock.advance(60_000);
    expect((await s.call("POST", `/${first.id}/read`)).body.data).toEqual({ id: first.id, readAt });
    expect(await s.unread()).toEqual({ unread: 1 });
    expect(s.access.notifications.reads[0]?.createdBy).toBe(`admin:${s.admin.admin.id}`);

    for (const id of [hidden.id, crypto.randomUUID()]) {
      const missing = await s.call("POST", `/${id}/read`);
      expect(missing.res.status).toBe(404);
      expect(missing.body.error).toMatchObject({ message: "notification not found" });
    }

    expect((await s.call("POST", "/read-all")).body.data).toEqual({ updated: 1 });
    expect((await s.call("POST", "/read-all")).body.data).toEqual({ updated: 0 });
    expect(await s.unread()).toEqual({ unread: 0 });
  });

  it("status baca per admin", async () => {
    const s = setup();
    await s.seed("order_paid", "satu");
    await s.call("POST", "/read-all");
    // Admin kedua menjadi yang login.
    signInAdmin(s.container, ["order.read"]);
    expect(await s.unread()).toEqual({ unread: 1 });
  });

  it("mutasi wajib CSRF", async () => {
    const s = setup();
    const { res } = await s.call("POST", "/read-all", s.admin.read);
    expect(res.status).toBe(403);
  });

  it("tanpa sesi → 401 envelope, termasuk stream", async () => {
    const s = setup();
    s.container.fakes.adminSession.session = null;
    for (const path of ["/", "/summary", "/stream"]) {
      const { res, body } = await s.call("GET", path);
      expect(res.status).toBe(401);
      expect(body.error).toMatchObject({ code: "UNAUTHORIZED" });
    }
    expect(s.notificationHub.listenerCount()).toBe(0);
  });
});

describe("notifikasi admin: stream SSE", () => {
  async function open() {
    const s = setup();
    const abort = new AbortController();
    const res = await s.app.handle(
      new Request(`${BASE}/stream`, { headers: s.admin.read, signal: abort.signal }),
    );
    return { ...s, abort, res, next: chunkReader(res) };
  }

  it("ping pertama, lalu hanya notifikasi yang boleh dilihat; abort melepas langganan", async () => {
    const s = await open();
    expect(s.res.status).toBe(200);
    expect(s.res.headers.get("content-type")).toContain("text/event-stream");
    expect(s.res.headers.get("cache-control")).toBe("no-cache");
    expect(s.res.headers.get("x-accel-buffering")).toBe("no");
    expect(await s.next()).toStartWith("event: ping\n");
    expect(s.notificationHub.listenerCount()).toBe(1);

    const createdAt = s.clock.now();
    s.notificationHub.publish({ ...notification("inquiry_received", "rahasia"), createdAt });
    const visible = notification("order_paid", "WEB-1 from Budi");
    s.notificationHub.publish({ ...visible, createdAt });
    const chunk = await s.next();
    expect(chunk).toStartWith("event: notification\ndata: ");
    expect(JSON.parse(chunk?.split("data: ")[1] ?? "")).toEqual({
      id: visible.id,
      type: "order_paid",
      title: "Judul",
      body: "WEB-1 from Budi",
      link: "/orders/1",
      createdAt: createdAt.toISOString(),
      readAt: null,
    });

    s.abort.abort();
    expect(s.notificationHub.listenerCount()).toBe(0);
  });

  it("dicatat sebagai action tanpa isi notifikasi", async () => {
    const s = await open();
    await s.next();
    s.notificationHub.publish({
      ...notification("order_paid", "isi-sensitif"),
      createdAt: s.clock.now(),
    });
    await s.next();
    s.abort.abort();
    expect(s.container.logger.entries("action").map((e) => e.fields.action)).toContain(
      "notification.notification.stream",
    );
    expect(JSON.stringify(s.container.logger.logged)).not.toContain("isi-sensitif");
  });
});
