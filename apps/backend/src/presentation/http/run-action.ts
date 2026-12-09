import type { AppLogger } from "../../application/ports/logger.port";
import type { ActionContext } from "../../application/shared/action-context";
import type { UseCase } from "../../application/shared/use-case";
import { actorToString } from "../../domain/shared/actor";
import { DomainError } from "../../domain/shared/errors";

/**
 * SATU-SATUNYA cara controller menjalankan use case. Mencatat log `action`
 * (00 §7.2) untuk sukses maupun gagal, lalu meneruskan hasil/error apa adanya
 * (error diterjemahkan ke envelope oleh error-handler plugin).
 */
export async function runAction<I, O>(
  logger: AppLogger,
  useCase: UseCase<I, O>,
  input: I,
  ctx: ActionContext,
  options: { entityId?: (output: O) => string | undefined } = {},
): Promise<O> {
  const startedAt = performance.now();
  const base = {
    type: "action",
    action: useCase.name,
    actor: actorToString(ctx.actor),
    requestId: ctx.requestId,
  };
  try {
    const output = await useCase.execute(input, ctx);
    logger.info(
      {
        ...base,
        outcome: "success",
        durationMs: elapsed(startedAt),
        entityId: options.entityId?.(output),
      },
      "action",
    );
    return output;
  } catch (err) {
    if (err instanceof DomainError) {
      logger.warn(
        { ...base, outcome: "failure", durationMs: elapsed(startedAt), errorCode: err.code },
        "action",
      );
    } else {
      logger.error(
        {
          ...base,
          outcome: "failure",
          durationMs: elapsed(startedAt),
          errorCode: "INTERNAL_ERROR",
          err,
        },
        "action",
      );
    }
    throw err;
  }
}

function elapsed(startedAt: number): number {
  return Math.round((performance.now() - startedAt) * 100) / 100;
}
