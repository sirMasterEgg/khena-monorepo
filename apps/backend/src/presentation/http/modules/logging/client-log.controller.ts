import { CLIENT_LOG_LEVELS, CLIENT_LOG_LIMITS, LOG_SOURCES } from "@khena/shared";
import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { RateLimitedError, UnsupportedMediaTypeError } from "../../../../domain/shared/errors";
import { clientIp, FixedWindowRateLimiter } from "../../rate-limiter";
import { contextOf, setRequestActor } from "../../request-state";
import { dataEnvelope, errorEnvelope } from "../../schemas/common";

const logEntry = t.Object({
  level: t.Union(CLIENT_LOG_LEVELS.map((level) => t.Literal(level))),
  event: t.String({ maxLength: 100 }),
  path: t.String({ maxLength: 2000 }),
  timestamp: t.String({ maxLength: 40 }),
  context: t.Optional(
    t.Record(t.String(), t.Union([t.String(), t.Number(), t.Boolean(), t.Null()])),
  ),
});

/**
 * POST /api/logs. Tanpa sesi dan tanpa CSRF (pengecualian tercatat). `parse: "json"`
 * menolak body non-JSON supaya endpoint tidak bisa dipanggil lewat form lintas situs.
 * Memanggil use case langsung tanpa runAction (lihat catatan di use case).
 */
export const clientLogController = (c: Container) => {
  const limiter = new FixedWindowRateLimiter({
    limit: CLIENT_LOG_LIMITS.rateLimitPerMinute,
    windowMs: 60_000,
  });

  return new Elysia({ name: "client-log-controller" }).post(
    "/logs",
    async ({ request, body, server, set }) => {
      if (!limiter.consume(clientIp(request, server, c.config.trustProxy))) {
        throw new RateLimitedError();
      }
      await identifyClientActor(c, request, body.source);
      const result = await c.useCases.logging.recordClientLogs.execute(
        { batch: body, userAgent: request.headers.get("user-agent")?.slice(0, 200) ?? null },
        contextOf(request),
      );
      set.status = 202;
      return { data: result };
    },
    {
      parse: "json",
      // `parse: "json"` di Elysia tetap mem-parse body text/plain. Tanpa guard ini, form
      // lintas situs (enctype text/plain, tanpa preflight CORS) bisa mengirim log.
      beforeHandle: ({ request }) => {
        const contentType = request.headers.get("content-type") ?? "";
        if (!contentType.toLowerCase().startsWith("application/json")) {
          throw new UnsupportedMediaTypeError("unsupported media type");
        }
      },
      body: t.Object({
        source: t.Union(LOG_SOURCES.map((source) => t.Literal(source))),
        entries: t.Array(logEntry, { minItems: 1, maxItems: CLIENT_LOG_LIMITS.maxEntriesPerBatch }),
      }),
      response: {
        202: dataEnvelope(t.Object({ accepted: t.Number(), rejected: t.Number() })),
        415: errorEnvelope,
        422: errorEnvelope,
        429: errorEnvelope,
      },
    },
  );
};

/**
 * Actor log client dari cookie sesi sesuai `source`: webadmin → admin, webclient → user.
 * Tanpa sesi valid tetap anonymous. Endpoint tidak pernah menolak karena sesi.
 */
async function identifyClientActor(c: Container, request: Request, source: string): Promise<void> {
  if (source === "webadmin") {
    const current = await c.auth.adminResolver.resolve(request.headers);
    if (current) setRequestActor(request, { kind: "admin", id: current.administrator.id });
  } else if (source === "webclient") {
    const user = await c.auth.userSessions.read(request.headers);
    if (user) setRequestActor(request, { kind: "user", id: user.userId });
  }
}
