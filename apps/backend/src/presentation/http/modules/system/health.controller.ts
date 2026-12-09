import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import { dataEnvelope } from "../../schemas/common";

export const healthController = (c: Container) =>
  new Elysia({ name: "health-controller" }).get(
    "/health",
    async ({ request, status }) => {
      const result = await runAction(
        c.logger,
        c.useCases.system.checkHealth,
        undefined,
        contextOf(request),
      );
      if (result.status === "ok") {
        return { data: { status: "ok" as const, database: result.database } };
      }
      return status(503, { data: { status: "degraded" as const, database: result.database } });
    },
    {
      response: {
        200: dataEnvelope(t.Object({ status: t.Literal("ok"), database: t.Boolean() })),
        503: dataEnvelope(t.Object({ status: t.Literal("degraded"), database: t.Boolean() })),
      },
    },
  );
