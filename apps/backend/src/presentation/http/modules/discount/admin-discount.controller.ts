import {
  DISCOUNT_DISPLAY_STATUSES,
  DISCOUNT_STATUSES,
  DISCOUNT_TARGETS,
  DISCOUNT_TYPES,
} from "@khena/shared";
import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { adminSessionPlugin } from "../../plugins/admin-session.plugin";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import {
  dataEnvelope,
  errorResponses,
  listEnvelope,
  literalUnion,
  paginationQuery,
  toListBody,
  toPageQuery,
} from "../../schemas/common";
import { idParams } from "../access/access.schemas";
import { toDiscountDto, toDiscountListItemDto } from "./discount.mapper";

const nullableString = t.Union([t.String(), t.Null()]);
const nullableNumber = t.Union([t.Number(), t.Null()]);
const typeSchema = literalUnion(DISCOUNT_TYPES);
const targetSchema = literalUnion(DISCOUNT_TARGETS);
const displayStatusSchema = literalUnion(DISCOUNT_DISPLAY_STATUSES);

const listItemSchema = t.Object({
  id: t.String(),
  code: t.String(),
  discountType: typeSchema,
  discountValue: t.Number(),
  appliesToType: targetSchema,
  appliesToId: nullableString,
  startDate: t.String(),
  endDate: t.String(),
  used: t.Number(),
  usageLimit: nullableNumber,
  status: displayStatusSchema,
});

const discountSchema = t.Object({
  id: t.String(),
  code: t.String(),
  discountType: typeSchema,
  discountValue: t.Number(),
  appliesToType: targetSchema,
  appliesToId: nullableString,
  targetName: nullableString,
  startDate: t.String(),
  endDate: t.String(),
  usageLimit: nullableNumber,
  used: t.Number(),
  status: displayStatusSchema,
  createdAt: t.String(),
  createdBy: t.String(),
  updatedAt: t.String(),
  updatedBy: t.String(),
});

const statsSchema = t.Object({
  totalActiveDiscounts: t.Number(),
  totalExpiringSoon: t.Number(),
  totalRedemptions: t.Number(),
  totalRevenueImpact: t.Number(),
  statusCounts: t.Object({
    all: t.Number(),
    active: t.Number(),
    scheduled: t.Number(),
    expired: t.Number(),
    inactive: t.Number(),
  }),
});

const fields = {
  code: t.String({ minLength: 1, maxLength: 50 }),
  discountType: typeSchema,
  discountValue: t.Integer({ minimum: 0 }),
  appliesToType: targetSchema,
  // uuid wajib: nilainya dipakai mencari baris sasaran tanpa dilindungi FK.
  appliesToId: t.Optional(t.Union([t.String({ format: "uuid" }), t.Null()])),
  startDate: t.String({ format: "date-time" }),
  endDate: t.String({ format: "date-time" }),
  usageLimit: t.Optional(t.Union([t.Integer({ minimum: 1 }), t.Null()])),
  status: literalUnion(DISCOUNT_STATUSES),
};

export const adminDiscountController = (c: Container) => {
  const uc = c.useCases.discount;
  return (
    new Elysia({ name: "admin-discount-controller", prefix: "/admin/discounts" })
      .use(adminSessionPlugin(c))
      .post(
        "/",
        async ({ body, request, status }) => {
          const created = await runAction(c.logger, uc.createDiscount, body, contextOf(request), {
            entityId: (x) => x.id,
          });
          return status(201, { data: toDiscountDto(created) });
        },
        {
          requirePermission: "discount.create",
          parse: "json",
          body: t.Object(fields),
          response: { 201: dataEnvelope(discountSchema), ...errorResponses },
        },
      )
      .get(
        "/",
        async ({ query, request }) => {
          const result = await runAction(
            c.logger,
            uc.listDiscounts,
            { ...toPageQuery(query), search: query.search, status: query.status },
            contextOf(request),
          );
          return toListBody(result, toDiscountListItemDto);
        },
        {
          requirePermission: "discount.read",
          query: t.Object({
            ...paginationQuery,
            search: t.Optional(t.String({ maxLength: 50 })),
            status: t.Optional(displayStatusSchema),
          }),
          response: { 200: listEnvelope(listItemSchema), ...errorResponses },
        },
      )
      // Route statis didaftarkan sebelum "/:id" supaya tidak tertangkap parameter.
      .get(
        "/stats",
        async ({ request }) => ({
          data: await runAction(c.logger, uc.discountStats, undefined, contextOf(request)),
        }),
        {
          requirePermission: "discount.read",
          response: { 200: dataEnvelope(statsSchema), ...errorResponses },
        },
      )
      .get(
        "/:id",
        async ({ params, request }) => ({
          data: toDiscountDto(
            await runAction(c.logger, uc.getDiscount, { id: params.id }, contextOf(request)),
          ),
        }),
        {
          requirePermission: "discount.read",
          params: idParams,
          response: { 200: dataEnvelope(discountSchema), ...errorResponses },
        },
      )
      .patch(
        "/:id",
        async ({ params, body, request }) => ({
          data: toDiscountDto(
            await runAction(
              c.logger,
              uc.updateDiscount,
              { id: params.id, ...body },
              contextOf(request),
              { entityId: (x) => x.id },
            ),
          ),
        }),
        {
          requirePermission: "discount.update",
          parse: "json",
          params: idParams,
          body: t.Object(
            {
              code: t.Optional(fields.code),
              discountType: t.Optional(fields.discountType),
              discountValue: t.Optional(fields.discountValue),
              appliesToType: t.Optional(fields.appliesToType),
              appliesToId: fields.appliesToId,
              startDate: t.Optional(fields.startDate),
              endDate: t.Optional(fields.endDate),
              usageLimit: fields.usageLimit,
              status: t.Optional(fields.status),
            },
            { minProperties: 1 },
          ),
          response: { 200: dataEnvelope(discountSchema), ...errorResponses },
        },
      )
      .delete(
        "/:id",
        async ({ params, request }) => ({
          data: await runAction(
            c.logger,
            uc.deleteDiscount,
            { id: params.id },
            contextOf(request),
            {
              entityId: (x) => x.id,
            },
          ),
        }),
        {
          requirePermission: "discount.delete",
          params: idParams,
          response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
        },
      )
  );
};
