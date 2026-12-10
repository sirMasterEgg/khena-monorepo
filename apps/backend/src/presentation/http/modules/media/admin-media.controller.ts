import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { adminSessionPlugin } from "../../plugins/admin-session.plugin";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import { dataEnvelope, errorResponses, paginationQuery, toPageQuery } from "../../schemas/common";
import { idParams } from "../catalog/catalog.schemas";
import { toFolderDto, toMediaFileDto } from "./media.mapper";
import {
  folderDtoSchema,
  mediaBrowseDtoSchema,
  mediaFileDtoSchema,
  mediaTypeSchema,
} from "./media.schemas";

/** Upload juga bisa 413/415. */
const uploadErrors = { ...errorResponses, 413: errorResponses[400], 415: errorResponses[400] };

export const adminMediaController = (c: Container) => {
  const uc = c.useCases.media;
  const storage = c.storage;

  async function browse(path: string, query: Record<string, unknown>, request: Request) {
    const q = query as {
      type?: "image" | "video" | "audio" | "document";
      search?: string;
      page?: number;
      limit?: number;
    };
    const result = await runAction(
      c.logger,
      uc.browse,
      { path, type: q.type, search: q.search, ...toPageQuery(q) },
      contextOf(request),
    );
    const { page, limit, total } = result.files;
    return {
      data: {
        path: result.path,
        breadcrumb: result.breadcrumb,
        folders: result.folders.map(toFolderDto),
        files: result.files.items.map((file) => toMediaFileDto(file, storage)),
      },
      meta: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) },
    };
  }

  const browseQuery = t.Object({
    ...paginationQuery,
    type: t.Optional(mediaTypeSchema),
    search: t.Optional(t.String({ maxLength: 100 })),
  });
  const browseResponse = {
    200: t.Object({
      data: mediaBrowseDtoSchema,
      meta: t.Object({
        page: t.Number(),
        limit: t.Number(),
        total: t.Number(),
        totalPages: t.Number(),
      }),
    }),
    ...errorResponses,
  };

  return new Elysia({ name: "admin-media-controller", prefix: "/admin/media" })
    .use(adminSessionPlugin(c))
    .post(
      "/folder",
      async ({ body, request, status }) => {
        const folder = await runAction(
          c.logger,
          uc.createFolder,
          { name: body.name, parentPath: body.parentPath ?? "/" },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return status(201, { data: toFolderDto(folder) });
      },
      {
        requirePermission: "media.create",
        parse: "json",
        body: t.Object({
          name: t.String({ minLength: 1, maxLength: 100 }),
          parentPath: t.Optional(t.String({ maxLength: 1000 })),
        }),
        response: { 201: dataEnvelope(folderDtoSchema), ...errorResponses },
      },
    )
    .put(
      "/folder/:id",
      async ({ params, body, request }) => {
        const folder = await runAction(
          c.logger,
          uc.updateFolder,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data: toFolderDto(folder) };
      },
      {
        requirePermission: "media.update",
        parse: "json",
        params: idParams,
        body: t.Object(
          {
            name: t.Optional(t.String({ minLength: 1, maxLength: 100 })),
            parentId: t.Optional(t.Union([t.String({ format: "uuid" }), t.Null()])),
          },
          { minProperties: 1 },
        ),
        response: { 200: dataEnvelope(folderDtoSchema), ...errorResponses },
      },
    )
    .delete(
      "/folder/:id",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          uc.deleteFolder,
          { id: params.id },
          contextOf(request),
          {
            entityId: (x) => x.id,
          },
        );
        return { data };
      },
      {
        requirePermission: "media.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    )
    .post(
      "/upload-direct",
      async ({ body, request, status }) => {
        const file = await runAction(
          c.logger,
          uc.uploadDirect,
          {
            bytes: new Uint8Array(await body.file.arrayBuffer()),
            originalName: body.file.name,
            claimedMime: body.file.type,
            path: body.path ?? "/",
            altText: body.altText ?? null,
          },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return status(201, { data: toMediaFileDto(file, storage) });
      },
      {
        requirePermission: "media.create",
        body: t.Object({
          file: t.File(),
          path: t.Optional(t.String({ maxLength: 1000 })),
          altText: t.Optional(t.String({ maxLength: 500 })),
        }),
        response: { 201: dataEnvelope(mediaFileDtoSchema), ...uploadErrors },
      },
    )
    .post(
      "/upload-multipart/init",
      async ({ body, request, status }) => {
        const data = await runAction(c.logger, uc.multipartInit, body, contextOf(request), {
          entityId: (x) => x.mediaId,
        });
        return status(201, { data });
      },
      {
        requirePermission: "media.create",
        parse: "json",
        body: t.Object({
          fileName: t.String({ minLength: 1, maxLength: 255 }),
          mimeType: t.String({ minLength: 1, maxLength: 100 }),
          sizeBytes: t.Integer({ minimum: 1 }),
          path: t.String({ maxLength: 1000, default: "/" }),
        }),
        response: {
          201: dataEnvelope(
            t.Object({ mediaId: t.String(), uploadId: t.String(), partSize: t.Number() }),
          ),
          ...uploadErrors,
        },
      },
    )
    .post(
      "/upload-multipart/part",
      async ({ body, request }) => {
        const data = await runAction(
          c.logger,
          uc.multipartPart,
          {
            mediaId: body.mediaId,
            partNumber: body.partNumber,
            bytes: new Uint8Array(await body.chunk.arrayBuffer()),
          },
          contextOf(request),
          { entityId: () => body.mediaId },
        );
        return { data };
      },
      {
        requirePermission: "media.create",
        body: t.Object({
          mediaId: t.String({ format: "uuid" }),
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
      "/upload-multipart/complete",
      async ({ body, request }) => {
        const file = await runAction(c.logger, uc.multipartComplete, body, contextOf(request), {
          entityId: (x) => x.id,
        });
        return { data: toMediaFileDto(file, storage) };
      },
      {
        requirePermission: "media.create",
        parse: "json",
        body: t.Object({
          mediaId: t.String({ format: "uuid" }),
          parts: t.Array(t.Object({ partNumber: t.Integer({ minimum: 1 }), etag: t.String() }), {
            minItems: 1,
            maxItems: 10000,
          }),
        }),
        response: { 200: dataEnvelope(mediaFileDtoSchema), ...uploadErrors },
      },
    )
    .post(
      "/upload-multipart/abort",
      async ({ body, request }) => {
        const data = await runAction(c.logger, uc.multipartAbort, body, contextOf(request), {
          entityId: (x) => x.id,
        });
        return { data };
      },
      {
        requirePermission: "media.create",
        parse: "json",
        body: t.Object({ mediaId: t.String({ format: "uuid" }) }),
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    )
    .get(
      "/files/:id",
      async ({ params, request }) => {
        const file = await runAction(c.logger, uc.getFile, { id: params.id }, contextOf(request));
        return { data: toMediaFileDto(file, storage) };
      },
      {
        requirePermission: "media.read",
        params: idParams,
        response: { 200: dataEnvelope(mediaFileDtoSchema), ...errorResponses },
      },
    )
    .get(
      "/files/:id/download",
      async ({ params, request }) => {
        const { file, object } = await runAction(
          c.logger,
          uc.downloadFile,
          { id: params.id },
          contextOf(request),
        );
        // Respons sukses berupa file dikecualikan dari envelope (00 §4.3, K29).
        return new Response(object.body, {
          headers: {
            "Content-Type": object.contentType || file.mimeType,
            "Content-Length": String(object.sizeBytes),
            "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
          },
        });
      },
      { requirePermission: "media.read", params: idParams },
    )
    .patch(
      "/files/:id",
      async ({ params, body, request }) => {
        const file = await runAction(
          c.logger,
          uc.updateFile,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data: toMediaFileDto(file, storage) };
      },
      {
        requirePermission: "media.update",
        parse: "json",
        params: idParams,
        body: t.Object(
          {
            name: t.Optional(t.String({ minLength: 1, maxLength: 255 })),
            altText: t.Optional(t.Union([t.String({ maxLength: 500 }), t.Null()])),
            folderId: t.Optional(t.Union([t.String({ format: "uuid" }), t.Null()])),
          },
          { minProperties: 1 },
        ),
        response: { 200: dataEnvelope(mediaFileDtoSchema), ...errorResponses },
      },
    )
    .delete(
      "/files/:id",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          uc.deleteFile,
          { id: params.id },
          contextOf(request),
          {
            entityId: (x) => x.id,
          },
        );
        return { data };
      },
      {
        requirePermission: "media.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    )
    .get("/", ({ query, request }) => browse("/", query, request), {
      requirePermission: "media.read",
      query: browseQuery,
      response: browseResponse,
    })
    .get("/*", ({ params, query, request }) => browse(params["*"] ?? "/", query, request), {
      requirePermission: "media.read",
      query: browseQuery,
      response: browseResponse,
    });
};
