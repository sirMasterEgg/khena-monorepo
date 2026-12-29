import { PAGE_STATUSES } from "@khena/shared";
import { Elysia, t } from "elysia";
import type { PageUpload } from "../../../../application/cms/page-use-cases";
import type { Container } from "../../../../container";
import { adminSessionPlugin } from "../../plugins/admin-session.plugin";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import { dataEnvelope, errorResponses, literalUnion } from "../../schemas/common";
import { idParams } from "../access/access.schemas";

const pageSchema = t.Object({
  id: t.String(),
  page: t.String(),
  section: t.String(),
  status: literalUnion(PAGE_STATUSES),
  // Bentuk `data` berbeda per section dan divalidasi di domain.
  data: t.Unknown(),
  createdAt: t.String(),
  createdBy: t.String(),
  updatedAt: t.String(),
  updatedBy: t.String(),
});

export const publicPageSchema = t.Object({
  id: t.String(),
  page: t.String(),
  section: t.String(),
  data: t.Unknown(),
});

/**
 * Elysia otomatis mem-parse field multipart yang berisi JSON menjadi objek/array, jadi `data`
 * bisa tiba sebagai string atau sudah berupa objek. Bentuk akhirnya selalu string JSON.
 */
const dataField = t.Union([
  t.String({ minLength: 2 }),
  t.Object({}, { additionalProperties: true }),
  t.Array(t.Unknown()),
]);

function dataText(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** Field teks pada multipart; field lain yang berisi File dianggap file yang dirujuk `@file:`. */
const TEXT_FIELDS = new Set(["page", "section", "status", "data"]);

async function collectUploads(body: Record<string, unknown>): Promise<PageUpload[]> {
  const uploads: PageUpload[] = [];
  for (const [field, value] of Object.entries(body)) {
    if (TEXT_FIELDS.has(field)) continue;
    // `file.type` dari client tidak dipercaya: tipe dideteksi dari isi di use case.
    if (value instanceof File) {
      uploads.push({
        field,
        bytes: new Uint8Array(await value.arrayBuffer()),
        fileName: value.name,
      });
    }
  }
  return uploads;
}

/** Respons upload mencakup 413 dan 415 selain error standar. */
const uploadErrors = { ...errorResponses, 413: errorResponses[400], 415: errorResponses[400] };

/**
 * CMS halaman storefront (`/admin/pages`). Body multipart: `data` berupa JSON string dan file
 * dirujuk dari dalam `data` dengan `@file:<namaField>`.
 */
export const adminPageController = (c: Container) => {
  const uc = c.useCases.cms;
  return new Elysia({ name: "admin-page-controller", prefix: "/admin/pages" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request }) => ({
        data: await runAction(c.logger, uc.listPages, { page: query.page }, contextOf(request)),
      }),
      {
        requirePermission: "page.read",
        query: t.Object({ page: t.Optional(t.String({ maxLength: 50 })) }),
        response: { 200: dataEnvelope(t.Array(pageSchema)), ...errorResponses },
      },
    )
    .get(
      "/:id",
      async ({ params, request }) => ({
        data: await runAction(c.logger, uc.getPage, { id: params.id }, contextOf(request), {
          entityId: (x) => x.id,
        }),
      }),
      {
        requirePermission: "page.read",
        params: idParams,
        response: { 200: dataEnvelope(pageSchema), ...errorResponses },
      },
    )
    .post(
      "/",
      async ({ body, request, set }) => {
        const data = await runAction(
          c.logger,
          uc.createPage,
          {
            page: body.page,
            section: body.section,
            status: body.status,
            data: dataText(body.data) ?? "",
            files: await collectUploads(body),
          },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        set.status = 201;
        return { data };
      },
      {
        requirePermission: "page.create",
        // multipart/form-data: tanpa `parse: "json"`. Field file dinamis, jadi properti tambahan boleh.
        body: t.Object(
          {
            page: t.String({ minLength: 1, maxLength: 50 }),
            section: t.String({ minLength: 1, maxLength: 50 }),
            status: literalUnion(PAGE_STATUSES),
            data: dataField,
          },
          { additionalProperties: true },
        ),
        response: { 201: dataEnvelope(pageSchema), ...uploadErrors },
      },
    )
    .post(
      "/uploads",
      async ({ body, request, status }) => {
        const data = await runAction(c.logger, uc.initUpload, body, contextOf(request), {
          entityId: (x) => x.uploadId,
        });
        return status(201, { data });
      },
      {
        requirePermission: "page.update",
        parse: "json",
        body: t.Object({
          page: t.String({ minLength: 1, maxLength: 50 }),
          section: t.String({ minLength: 1, maxLength: 50 }),
          mimeType: t.String({ minLength: 1, maxLength: 100 }),
          sizeBytes: t.Integer({ minimum: 1 }),
        }),
        response: {
          201: dataEnvelope(t.Object({ uploadId: t.String(), partSize: t.Number() })),
          ...uploadErrors,
        },
      },
    )
    .post(
      "/uploads/:id/parts",
      async ({ params, body, request }) => ({
        data: await runAction(
          c.logger,
          uc.putUploadPart,
          {
            id: params.id,
            partNumber: body.partNumber,
            bytes: new Uint8Array(await body.chunk.arrayBuffer()),
          },
          contextOf(request),
          { entityId: () => params.id },
        ),
      }),
      {
        requirePermission: "page.update",
        params: idParams,
        body: t.Object({
          partNumber: t.Numeric({ minimum: 1, maximum: 10000 }),
          chunk: t.File(),
        }),
        response: {
          200: dataEnvelope(t.Object({ partNumber: t.Number(), etag: t.String() })),
          ...uploadErrors,
        },
      },
    )
    .post(
      "/uploads/:id/complete",
      async ({ params, body, request }) => ({
        data: await runAction(
          c.logger,
          uc.completeUpload,
          { id: params.id, parts: body.parts },
          contextOf(request),
          { entityId: (x) => x.id },
        ),
      }),
      {
        requirePermission: "page.update",
        parse: "json",
        params: idParams,
        body: t.Object({
          parts: t.Array(t.Object({ partNumber: t.Integer({ minimum: 1 }), etag: t.String() }), {
            minItems: 1,
            maxItems: 10000,
          }),
        }),
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...uploadErrors },
      },
    )
    .delete(
      "/uploads/:id",
      async ({ params, request }) => ({
        data: await runAction(c.logger, uc.abortUpload, { id: params.id }, contextOf(request), {
          entityId: (x) => x.id,
        }),
      }),
      {
        requirePermission: "page.update",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    )
    .patch(
      "/:id",
      async ({ params, body, request }) => ({
        data: await runAction(
          c.logger,
          uc.updatePage,
          {
            id: params.id,
            page: body.page,
            section: body.section,
            status: body.status,
            data: dataText(body.data),
            files: await collectUploads(body),
          },
          contextOf(request),
          { entityId: (x) => x.id },
        ),
      }),
      {
        requirePermission: "page.update",
        params: idParams,
        body: t.Object(
          {
            page: t.Optional(t.String({ minLength: 1, maxLength: 50 })),
            section: t.Optional(t.String({ minLength: 1, maxLength: 50 })),
            status: t.Optional(literalUnion(PAGE_STATUSES)),
            data: t.Optional(dataField),
          },
          { additionalProperties: true },
        ),
        response: { 200: dataEnvelope(pageSchema), ...uploadErrors },
      },
    );
};

/** Storefront (`/pages`): tanpa guard, hanya section `published`. */
export const publicPageController = (c: Container) =>
  new Elysia({ name: "public-page-controller", prefix: "/pages" }).get(
    "/",
    async ({ query, request }) => ({
      data: await runAction(
        c.logger,
        c.useCases.cms.listPublicPages,
        { page: query.page, section: query.section },
        contextOf(request),
      ),
    }),
    {
      query: t.Object({
        page: t.Optional(t.String({ maxLength: 50 })),
        section: t.Optional(t.String({ maxLength: 50 })),
      }),
      response: { 200: dataEnvelope(t.Array(publicPageSchema)), ...errorResponses },
    },
  );
