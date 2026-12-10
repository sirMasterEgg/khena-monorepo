import { MEDIA_STATUSES, MEDIA_TYPES } from "@khena/shared";
import { t } from "elysia";
import { literalUnion } from "../../schemas/common";

const audit = {
  createdAt: t.String(),
  createdBy: t.String(),
  updatedAt: t.String(),
  updatedBy: t.String(),
};

export const mediaTypeSchema = literalUnion(MEDIA_TYPES);
const nullable = <T extends import("elysia").TSchema>(schema: T) => t.Union([schema, t.Null()]);

export const folderDtoSchema = t.Object({
  id: t.String(),
  name: t.String(),
  parentId: nullable(t.String()),
  path: t.String(),
  ...audit,
});

export const mediaFileDtoSchema = t.Object({
  id: t.String(),
  folderId: nullable(t.String()),
  name: t.String(),
  originalName: nullable(t.String()),
  type: mediaTypeSchema,
  mimeType: t.String(),
  extension: nullable(t.String()),
  sizeBytes: t.Number(),
  width: nullable(t.Number()),
  height: nullable(t.Number()),
  altText: nullable(t.String()),
  status: literalUnion(MEDIA_STATUSES),
  url: t.String(),
  path: t.String(),
  ...audit,
});

export const mediaBrowseDtoSchema = t.Object({
  path: t.String(),
  breadcrumb: t.Array(t.Object({ id: t.String(), name: t.String(), path: t.String() })),
  folders: t.Array(folderDtoSchema),
  files: t.Array(mediaFileDtoSchema),
});
