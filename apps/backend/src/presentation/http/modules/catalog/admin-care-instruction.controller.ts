import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { adminSessionPlugin } from "../../plugins/admin-session.plugin";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import { dataEnvelope, errorResponses } from "../../schemas/common";
import { adminCareInstructionDtoSchema, idParams } from "./catalog.schemas";
import { toAdminCareInstructionDto } from "./taxonomy.mapper";

// Panjang teks 3–255 adalah aturan bisnis (400 di domain); batas di sini hanya pagar ukuran.
const instruction = t.String({ maxLength: 2000 });
const sortOrder = t.Integer({ minimum: 0, maximum: 1_000_000 });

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
        return { data: items.map(toAdminCareInstructionDto) };
      },
      {
        requirePermission: "care_instruction.read",
        response: {
          200: dataEnvelope(t.Array(adminCareInstructionDtoSchema)),
          ...errorResponses,
        },
      },
    )
    .post(
      "/",
      async ({ body, request, status }) => {
        const created = await runAction(
          c.logger,
          uc.createCareInstruction,
          body,
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return status(201, { data: toAdminCareInstructionDto(created) });
      },
      {
        requirePermission: "care_instruction.create",
        parse: "json",
        body: t.Object({ instruction, sortOrder: t.Optional(sortOrder) }),
        response: { 201: dataEnvelope(adminCareInstructionDtoSchema), ...errorResponses },
      },
    )
    .patch(
      "/:id",
      async ({ params, body, request }) => {
        const updated = await runAction(
          c.logger,
          uc.updateCareInstruction,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data: toAdminCareInstructionDto(updated) };
      },
      {
        requirePermission: "care_instruction.update",
        parse: "json",
        params: idParams,
        body: t.Object({
          instruction: t.Optional(instruction),
          sortOrder: t.Optional(sortOrder),
        }),
        response: { 200: dataEnvelope(adminCareInstructionDtoSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          uc.deleteCareInstruction,
          { id: params.id },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data };
      },
      {
        requirePermission: "care_instruction.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    );
};
