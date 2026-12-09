import type { ValidationIssue } from "@khena/shared";
import { Elysia } from "elysia";
import type { AppLogger } from "../../../application/ports/logger.port";
import { DomainError } from "../../../domain/shared/errors";
import { ERROR_HTTP_STATUS, errorBody } from "../error-status";
import { getRequestState } from "../request-state";

// Kode unique violation Postgres. Sengaja diduplikasi dari infrastructure/db/query-helpers.ts
// karena presentation dilarang mengimpor infrastructure (00 §3.1).
const PG_UNIQUE_VIOLATION = "23505";

/** Cari property `code` Postgres di error itu sendiri atau di rantai `cause` (Drizzle membungkus error pg). */
function hasPgCode(error: unknown, code: string): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
    if ("code" in current && current.code === code) return true;
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}

/**
 * Menerjemahkan semua error menjadi envelope (00 §4). Tidak menulis log untuk 4xx
 * karena sudah dicatat request-logger dan runAction.
 */
export const errorHandlerPlugin = (logger: AppLogger) =>
  new Elysia({ name: "error-handler" }).onError(
    { as: "global" },
    ({ code, error, request, set }) => {
      if (error instanceof DomainError) {
        set.status = ERROR_HTTP_STATUS[error.code];
        return errorBody(error.code, error.message, error.details);
      }

      if (code === "VALIDATION") {
        // Hanya path dan message: `value` bisa berisi password.
        const issues: ValidationIssue[] = error.all.map((issue) => ({
          path: issue.path,
          message: issue.message,
        }));
        set.status = ERROR_HTTP_STATUS.VALIDATION_ERROR;
        return errorBody("VALIDATION_ERROR", "validation failed", issues);
      }

      if (code === "PARSE") {
        set.status = ERROR_HTTP_STATUS.BAD_REQUEST;
        return errorBody("BAD_REQUEST", "invalid request body");
      }

      if (code === "NOT_FOUND") {
        set.status = ERROR_HTTP_STATUS.NOT_FOUND;
        return errorBody("NOT_FOUND", "route not found");
      }

      if (hasPgCode(error, PG_UNIQUE_VIOLATION)) {
        set.status = ERROR_HTTP_STATUS.CONFLICT;
        return errorBody("CONFLICT", "data already exists");
      }

      logger.error(
        { type: "error", requestId: getRequestState(request).requestId, err: error },
        "unhandled error",
      );
      set.status = ERROR_HTTP_STATUS.INTERNAL_ERROR;
      return errorBody("INTERNAL_ERROR", "internal server error");
    },
  );
