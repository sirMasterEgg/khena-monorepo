import { describe, expect, it } from "bun:test";
import { createTestContainer } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

const validLog = {
  source: "webclient",
  entries: [
    {
      level: "info",
      event: "page.view",
      path: "/?a=1",
      timestamp: "2026-01-01T00:00:00Z",
      context: { route: "/" },
    },
  ],
};

function postLogs(
  body: unknown,
  headers: Record<string, string> = { "content-type": "application/json" },
) {
  return new Request("http://localhost/api/logs", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("app http", () => {
  it("GET /api/health mengembalikan 200 dengan envelope", async () => {
    const app = createApp(createTestContainer());
    const res = await app.handle(new Request("http://localhost/api/health"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { status: "ok", database: true } });
  });

  it("GET /api/health mengembalikan 503 degraded kalau database mati", async () => {
    const app = createApp(createTestContainer({ database: { ping: async () => false } }));
    const res = await app.handle(new Request("http://localhost/api/health"));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ data: { status: "degraded", database: false } });
  });

  it("route yang tidak ada mengembalikan 404 NOT_FOUND", async () => {
    const app = createApp(createTestContainer());
    const res = await app.handle(new Request("http://localhost/api/nope"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: "NOT_FOUND", message: "route not found", details: null },
    });
  });

  it("POST /api/logs dengan body salah mengembalikan 422 tanpa value", async () => {
    const app = createApp(createTestContainer());
    const res = await app.handle(postLogs({ source: "hacker", entries: [], password: "rahasia" }));
    expect(res.status).toBe(422);
    const body = (await res.json()) as {
      error: { code: string; details: Record<string, unknown>[] };
    };
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(body.error.details)).toBe(true);
    expect(body.error.details.length).toBeGreaterThan(0);
    for (const issue of body.error.details) {
      expect(Object.keys(issue).sort()).toEqual(["message", "path"]);
    }
    expect(JSON.stringify(body)).not.toContain("rahasia");
  });

  it("POST /api/logs yang valid mengembalikan 202 dan mencatat log client", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    const res = await app.handle(postLogs(validLog));
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ data: { accepted: 1, rejected: 0 } });
    const [entry] = container.logger.entries("client");
    expect(entry?.fields).toMatchObject({ source: "webclient", path: "/", actor: "anonymous" });
  });

  it("POST /api/logs dengan Content-Type text/plain ditolak", async () => {
    const app = createApp(createTestContainer());
    const res = await app.handle(
      postLogs(JSON.stringify(validLog), { "content-type": "text/plain" }),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });

  it("POST /api/logs mengembalikan 429 setelah melewati rate limit", async () => {
    const app = createApp(createTestContainer());
    let last = 202;
    for (let i = 0; i < 125; i++) last = (await app.handle(postLogs(validLog))).status;
    expect(last).toBe(429);
  });

  it("menambahkan header X-Request-Id yang dibuat server", async () => {
    const app = createApp(createTestContainer());
    const res = await app.handle(new Request("http://localhost/api/health"));
    expect(res.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("memakai ulang X-Request-Id dari request, juga di response error", async () => {
    const app = createApp(createTestContainer());
    const headers = { "x-request-id": "client-req-12345" };
    const ok = await app.handle(new Request("http://localhost/api/health", { headers }));
    const notFound = await app.handle(new Request("http://localhost/api/nope", { headers }));
    expect(ok.headers.get("x-request-id")).toBe("client-req-12345");
    expect(notFound.headers.get("x-request-id")).toBe("client-req-12345");
  });

  it("mencatat satu log request per HTTP request tanpa query string", async () => {
    const container = createTestContainer();
    const app = createApp(container);
    await app.handle(new Request("http://localhost/api/health?token=rahasia"));
    await app.handle(new Request("http://localhost/api/nope"));
    // onAfterResponse berjalan sesudah response dikirim, jadi beri kesempatan hook selesai.
    await Bun.sleep(20);
    const requests = container.logger.entries("request");
    expect(requests.map((e) => [e.fields.path, e.fields.status, e.level])).toEqual([
      ["/api/health", 200, "info"],
      ["/api/nope", 404, "warn"],
    ]);
    expect(JSON.stringify(requests)).not.toContain("rahasia");
  });
});
