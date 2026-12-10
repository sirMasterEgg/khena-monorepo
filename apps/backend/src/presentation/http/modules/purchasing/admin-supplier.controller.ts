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
import { idParams } from "../access/access.schemas";
import { toSupplierDto } from "./supplier.mapper";

const nullableString = t.Union([t.String(), t.Null()]);

export const supplierDtoSchema = t.Object({
  id: t.String(),
  name: t.String(),
  contactPerson: nullableString,
  phone: nullableString,
  email: nullableString,
  note: nullableString,
  createdAt: t.String(),
  createdBy: t.String(),
  updatedAt: t.String(),
  updatedBy: t.String(),
});

// Digit, boleh diawali "+", boleh strip/spasi pemisah (sama dengan project lama).
const phone = t.String({ pattern: "^\\+?[0-9][0-9 -]{6,18}$", maxLength: 20 });
const email = t.String({ format: "email", maxLength: 320 });

export const adminSupplierController = (c: Container) => {
  const uc = c.useCases.purchasing;
  return new Elysia({ name: "admin-supplier-controller", prefix: "/admin/suppliers" })
    .use(adminSessionPlugin(c))
    .post(
      "/",
      async ({ body, request, status }) => {
        const created = await runAction(c.logger, uc.createSupplier, body, contextOf(request), {
          entityId: (x) => x.id,
        });
        return status(201, { data: toSupplierDto(created) });
      },
      {
        requirePermission: "supplier.create",
        parse: "json",
        body: t.Object({
          name: t.String({ minLength: 1, maxLength: 255 }),
          contactPerson: t.Optional(t.Union([t.String({ maxLength: 255 }), t.Null()])),
          phone: t.Optional(t.Union([phone, t.Null()])),
          email: t.Optional(t.Union([email, t.Null()])),
          note: t.Optional(t.Union([t.String({ maxLength: 5000 }), t.Null()])),
        }),
        response: { 201: dataEnvelope(supplierDtoSchema), ...errorResponses },
      },
    )
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          uc.listSuppliers,
          { ...toPageQuery(query), search: query.search },
          contextOf(request),
        );
        return toListBody(result, toSupplierDto);
      },
      {
        requirePermission: "supplier.read",
        query: t.Object({ ...paginationQuery, search: t.Optional(t.String({ maxLength: 100 })) }),
        response: { 200: listEnvelope(supplierDtoSchema), ...errorResponses },
      },
    )
    .get(
      "/:id",
      async ({ params, request }) => ({
        data: toSupplierDto(
          await runAction(c.logger, uc.getSupplier, { id: params.id }, contextOf(request)),
        ),
      }),
      {
        requirePermission: "supplier.read",
        params: idParams,
        response: { 200: dataEnvelope(supplierDtoSchema), ...errorResponses },
      },
    )
    .patch(
      "/:id",
      async ({ params, body, request }) => {
        const updated = await runAction(
          c.logger,
          uc.updateSupplier,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data: toSupplierDto(updated) };
      },
      {
        requirePermission: "supplier.update",
        parse: "json",
        params: idParams,
        body: t.Object(
          {
            name: t.Optional(t.String({ minLength: 1, maxLength: 255 })),
            contactPerson: t.Optional(t.Union([t.String({ maxLength: 255 }), t.Null()])),
            phone: t.Optional(t.Union([phone, t.Null()])),
            email: t.Optional(t.Union([email, t.Null()])),
            note: t.Optional(t.Union([t.String({ maxLength: 5000 }), t.Null()])),
          },
          { minProperties: 1 },
        ),
        response: { 200: dataEnvelope(supplierDtoSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ params, request }) => ({
        data: await runAction(c.logger, uc.deleteSupplier, { id: params.id }, contextOf(request), {
          entityId: (x) => x.id,
        }),
      }),
      {
        requirePermission: "supplier.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    );
};
