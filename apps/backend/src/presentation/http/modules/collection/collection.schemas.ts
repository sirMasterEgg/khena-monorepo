import { COLLECTION_STATUSES } from "@khena/shared";
import { t } from "elysia";
import { literalUnion } from "../../schemas/common";
import { mediaFileDtoSchema } from "../media/media.schemas";

const nullable = <T extends import("elysia").TSchema>(schema: T) => t.Union([schema, t.Null()]);

export const collectionStatusSchema = literalUnion(COLLECTION_STATUSES);

export const collectionDtoSchema = t.Object({
  id: t.String(),
  name: t.String(),
  slug: t.String(),
  description: nullable(t.String()),
  coverImage: nullable(mediaFileDtoSchema),
  bannerImage: nullable(mediaFileDtoSchema),
  status: collectionStatusSchema,
  totalProducts: t.Number(),
  createdAt: t.String(),
  createdBy: t.String(),
  updatedAt: t.String(),
  updatedBy: t.String(),
});

export const collectionDetailDtoSchema = t.Composite([
  collectionDtoSchema,
  t.Object({
    items: t.Array(
      t.Object({
        variantId: t.String(),
        sku: t.String(),
        productName: t.String(),
        sortOrder: t.Number(),
      }),
    ),
  }),
]);

export const collectionStatsDtoSchema = t.Object({
  totalCollections: t.Number(),
  published: t.Number(),
  draft: t.Number(),
  totalProductsInCollections: t.Number(),
});
