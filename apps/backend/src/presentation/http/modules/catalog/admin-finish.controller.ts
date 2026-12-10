import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { adminSessionPlugin } from "../../plugins/admin-session.plugin";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import {
  dataEnvelope,
  errorResponses,
  listEnvelope,
  paginationQuery,
  toListBody,
  toPageQuery,
} from "../../schemas/common";
import { careInstructionDtoSchema, finishDtoSchema, idParams } from "./catalog.schemas";
import { toFinishDto } from "./taxonomy.mapper";

export const adminFinishController = (c: Container) => {
  const uc = c.useCases.catalog;
  return new Elysia({ name: "admin-finish-controller", prefix: "/admin/finishes" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          uc.listFinishes,
          toPageQuery(query),
          contextOf(request),
        );
        return toListBody(result, toFinishDto);
      },
      {
        requirePermission: "finish.read",
        query: t.Object({ ...paginationQuery }),
        response: { 200: listEnvelope(finishDtoSchema), ...errorResponses },
      },
    )
    .post(
      "/",
      async ({ body, request, status }) => {
        const created = await runAction(c.logger, uc.createFinish, body, contextOf(request), {
          entityId: (x) => x.id,
        });
        return status(201, { data: toFinishDto(created) });
      },
      {
        requirePermission: "finish.create",
        parse: "json",
        body: t.Object({ name: t.String({ minLength: 2, maxLength: 60 }) }),
        response: { 201: dataEnvelope(finishDtoSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          uc.deleteFinish,
          { id: params.id },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data };
      },
      {
        requirePermission: "finish.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    );
};

export const adminCareInstructionController = (c: Container) => {
  const uc = c.useCases.catalog;
  return new Elysia({
    name: "admin-care-instruction-controller",
    prefix: "/admin/care-instructions",
  })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ request }) => {
        const items = await runAction(
          c.logger,
          uc.listCareInstructions,
          undefined,
          contextOf(request),
        );
        return { data: items };
      },
      {
        requirePermission: "care_instruction.read",
        response: { 200: dataEnvelope(t.Array(careInstructionDtoSchema)), ...errorResponses },
      },
    );
};
