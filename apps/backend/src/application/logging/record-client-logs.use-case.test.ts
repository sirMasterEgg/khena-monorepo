import { describe, expect, it } from "bun:test";
import { CLIENT_LOG_LIMITS, type ClientLogEntry } from "@khena/shared";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import { RecordClientLogsUseCase } from "./record-client-logs.use-case";

const ctx = { actor: { kind: "user" as const, id: "u-1" }, requestId: "req-12345678" };

function entry(overrides: Partial<ClientLogEntry> = {}): ClientLogEntry {
  return {
    level: "info",
    event: "page.view",
    path: "/products",
    timestamp: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function setup() {
  const logger = new InMemoryLogger();
  const useCase = new RecordClientLogsUseCase({ logger });
  const run = (entries: ClientLogEntry[]) =>
    useCase.execute({ batch: { source: "webclient", entries }, userAgent: "test-agent" }, ctx);
  return { logger, run };
}

describe("RecordClientLogsUseCase", () => {
  it("menolak event yang tidak cocok pola dan menghitungnya sebagai rejected", async () => {
    const { logger, run } = setup();
    const result = await run([entry(), entry({ event: "Bad Event!" }), entry({ event: "single" })]);
    expect(result).toEqual({ accepted: 1, rejected: 2 });
    expect(logger.entries("client")).toHaveLength(1);
  });

  it("membuang query string dan hash dari path", async () => {
    const { logger, run } = setup();
    await run([entry({ path: "/a?b=1#c" }), entry({ path: "/x#frag" })]);
    const paths = logger.entries("client").map((e) => e.fields.path);
    expect(paths).toEqual(["/a", "/x"]);
  });

  it("memotong path sesuai batas", async () => {
    const { logger, run } = setup();
    await run([entry({ path: `/${"a".repeat(1000)}` })]);
    expect(String(logger.entries("client")[0]?.fields.path).length).toBe(
      CLIENT_LOG_LIMITS.maxPathLength,
    );
  });

  it("membuang key sensitif di context tanpa memedulikan huruf besar", async () => {
    const { logger, run } = setup();
    await run([
      entry({
        context: {
          route: "/",
          password: "x",
          AccessToken: "t",
          clientSecret: "s",
          Cookie: "c",
          phoneNumber: "081",
          shippingAddress: "jl",
        },
      }),
    ]);
    expect(logger.entries("client")[0]?.fields.context).toEqual({ route: "/" });
  });

  it("memotong string di context dan membatasi jumlah key", async () => {
    const { logger, run } = setup();
    const context: Record<string, string | number> = { long: "x".repeat(900) };
    for (let i = 0; i < 40; i++) context[`k${i}`] = i;
    await run([entry({ context })]);
    const logged = logger.entries("client")[0]?.fields.context as Record<string, unknown>;
    expect(String(logged.long).length).toBe(CLIENT_LOG_LIMITS.maxStringLength);
    expect(Object.keys(logged).length).toBe(CLIENT_LOG_LIMITS.maxContextKeys);
  });

  it("membuang nilai non-primitif dari context", async () => {
    const { logger, run } = setup();
    const context = {
      ok: true,
      nested: { a: 1 },
      list: [1, 2],
    } as unknown as ClientLogEntry["context"];
    await run([entry({ context })]);
    expect(logger.entries("client")[0]?.fields.context).toEqual({ ok: true });
  });

  it("memakai level log sesuai entri", async () => {
    const { logger, run } = setup();
    await run([entry({ level: "info" }), entry({ level: "warn" }), entry({ level: "error" })]);
    expect(logger.entries("client").map((e) => e.level)).toEqual(["info", "warn", "error"]);
  });

  it("mencatat actor, requestId, source, dan waktu klien", async () => {
    const { logger, run } = setup();
    await run([entry()]);
    expect(logger.entries("client")[0]?.fields).toMatchObject({
      type: "client",
      source: "webclient",
      event: "page.view",
      actor: "user:u-1",
      requestId: "req-12345678",
      clientTime: "2026-01-01T00:00:00Z",
      userAgent: "test-agent",
    });
  });
});
