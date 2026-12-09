import { Elysia, StatusMap } from "elysia";
import type { AppLogger } from "../../../application/ports/logger.port";
import { actorToString } from "../../../domain/shared/actor";
import { getRequestState } from "../request-state";

function statusOf(response: unknown, setStatus: unknown): number {
  if (response instanceof Response) return response.status;
  if (typeof setStatus === "number") return setStatus;
  if (typeof setStatus === "string" && setStatus in StatusMap) {
    return StatusMap[setStatus as keyof typeof StatusMap];
  }
  return 200;
}

/** Satu entri `type: "request"` per HTTP request (00 §7.2). Path tanpa query string. */
export const requestLoggerPlugin = (logger: AppLogger) =>
  new Elysia({ name: "request-logger" }).onAfterResponse(
    { as: "global" },
    ({ request, set, responseValue }) => {
      const state = getRequestState(request);
      const status = statusOf(responseValue, set.status);
      const fields = {
        type: "request",
        requestId: state.requestId,
        method: request.method,
        path: new URL(request.url).pathname,
        status,
        durationMs: Math.round((performance.now() - state.startedAt) * 100) / 100,
        actor: actorToString(state.actor),
        userAgent: request.headers.get("user-agent")?.slice(0, 200) ?? null,
      };
      if (status >= 500) logger.error(fields, "request");
      else if (status >= 400) logger.warn(fields, "request");
      else logger.info(fields, "request");
    },
  );
