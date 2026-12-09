import {
  CLIENT_LOG_LIMITS,
  type ClientLogBatch,
  type ClientLogContext,
  LOG_EVENT_PATTERN,
} from "@khena/shared";
import { actorToString } from "../../domain/shared/actor";
import type { AppLogger } from "../ports/logger.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export interface RecordClientLogsInput {
  batch: ClientLogBatch;
  userAgent: string | null;
}

export interface RecordClientLogsOutput {
  accepted: number;
  rejected: number;
}

// Key context yang namanya mengandung kata ini dibuang: bisa memuat data pribadi/rahasia (00 §7.3).
const SENSITIVE_KEY = /password|token|secret|cookie|phone|address/i;

/** Buang query string dan hash, lalu potong. Query bisa memuat token atau data pribadi. */
function sanitizePath(path: string): string {
  const cut = path.search(/[?#]/);
  const clean = cut === -1 ? path : path.slice(0, cut);
  return clean.slice(0, CLIENT_LOG_LIMITS.maxPathLength);
}

function sanitizeContext(context: ClientLogContext | undefined): ClientLogContext | undefined {
  if (!context) return undefined;
  const result: ClientLogContext = {};
  let count = 0;
  for (const [key, value] of Object.entries(context)) {
    if (count >= CLIENT_LOG_LIMITS.maxContextKeys) break;
    if (SENSITIVE_KEY.test(key)) continue;
    if (typeof value === "string") {
      result[key] = value.slice(0, CLIENT_LOG_LIMITS.maxStringLength);
    } else if (typeof value === "number" || typeof value === "boolean" || value === null) {
      result[key] = value;
    } else {
      continue; // non-primitif dibuang
    }
    count += 1;
  }
  return result;
}

/**
 * Menulis log dari frontend ke logger backend. Dipanggil controller TANPA runAction
 * (pengecualian tercatat di instruksi 03): endpoint ini menulis log sendiri, mencatat
 * action per batch hanya menggandakan volume.
 */
export class RecordClientLogsUseCase
  implements UseCase<RecordClientLogsInput, RecordClientLogsOutput>
{
  readonly name = "logging.client_log.record";

  constructor(private readonly deps: { logger: AppLogger }) {}

  async execute(input: RecordClientLogsInput, ctx: ActionContext): Promise<RecordClientLogsOutput> {
    let accepted = 0;
    let rejected = 0;
    for (const entry of input.batch.entries) {
      if (!LOG_EVENT_PATTERN.test(entry.event)) {
        rejected += 1;
        continue;
      }
      this.deps.logger[entry.level](
        {
          type: "client",
          source: input.batch.source,
          event: entry.event,
          path: sanitizePath(entry.path),
          clientTime: entry.timestamp,
          actor: actorToString(ctx.actor),
          requestId: ctx.requestId,
          userAgent: input.userAgent,
          context: sanitizeContext(entry.context),
        },
        "client",
      );
      accepted += 1;
    }
    return { accepted, rejected };
  }
}
