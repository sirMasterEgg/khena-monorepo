import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { COLLECTION_SORT_FIELDS } from "../../../../domain/collection/collection.repository";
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
import { idParams, searchQuery } from "../catalog/catalog.schemas";
import { toCollectionDetailDto, toCollectionDto } from "./collection.mapper";
import {
  collectionDetailDtoSchema,
  collectionDtoSchema,
  collectionStatsDtoSchema,
  collectionStatusSchema,
} from "./collection.schemas";

const name = t.String({ minLength: 2, maxLength: 200 });
const slug = t.String({ minLength: 1, maxLength: 200 });
const nullableId = t.Union([t.String({ format: "uuid" }), t.Null()]);
const description = t.Union([t.String({ maxLength: 2000 }), t.Null()]);
const variantIds = t.Array(t.String({ format: "uuid" }), { maxItems: 500 });

export const adminCollectionController = (c: Container) => {
  const uc = c.useCases.collection;
  return new Elysia({ name: "admin-collection-controller", prefix: "/admin/collections" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          uc.listCollections,
          {
            ...toPageQuery(query),
            search: query.search,
            status: query.status,
            sort: query.sort,
            order: query.order,
          },
          contextOf(request),
        );
        return toListBody(result, (x) => toCollectionDto(x, c.storage));
      },
      {
        requirePermission: "collection.read",
        query: t.Object({
          ...paginationQuery,
          ...searchQuery,
          status: t.Optional(collectionStatusSchema),
          sort: t.Optional(literalUnion(COLLECTION_SORT_FIELDS)),
          order: t.Optional(literalUnion(["asc", "desc"] as const)),
        }),
        response: { 200: listEnvelope(collectionDtoSchema), ...errorResponses },
      },
    )
    .get(
      "/stats",
      async ({ request }) => ({
        data: await runAction(c.logger, uc.collectionStats, undefined, contextOf(request)),
      }),
      {
        requirePermission: "collection.read",
        response: { 200: dataEnvelope(collectionStatsDtoSchema), ...errorResponses },
      },
    )
    .get(
      "/:id",
      async ({ params, request }) => {
        const collection = await runAction(
          c.logger,
          uc.getCollection,
          { id: params.id },
          contextOf(request),
        );
        return { data: toCollectionDetailDto(collection, c.storage) };
      },
      {
        requirePermission: "collection.read",
        params: idParams,
        response: { 200: dataEnvelope(collectionDetailDtoSchema), ...errorResponses },
      },
    )
    .post(
      "/",
      async ({ body, request, status }) => {
        const created = await runAction(c.logger, uc.createCollection, body, contextOf(request), {
          entityId: (x) => x.id,
        });
        return status(201, { data: toCollectionDetailDto(created, c.storage) });
      },
      {
        requirePermission: "collection.create",
        parse: "json",
        body: t.Object({
          name,
          slug: t.Optional(slug),
          description: t.Optional(description),
          coverMediaId: t.Optional(nullableId),
          bannerMediaId: t.Optional(nullableId),
          status: collectionStatusSchema,
          variantIds: t.Optional(variantIds),
        }),
        response: { 201: dataEnvelope(collectionDetailDtoSchema), ...errorResponses },
      },
    )
    .patch(
      "/:id",
      async ({ params, body, request }) => {
        const updated = await runAction(
          c.logger,
          uc.updateCollection,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data: toCollectionDetailDto(updated, c.storage) };
      },
      {
        requirePermission: "collection.update",
        parse: "json",
        params: idParams,
        body: t.Object(
          {
            name: t.Optional(name),
            slug: t.Optional(slug),
            description: t.Optional(description),
            coverMediaId: t.Optional(nullableId),
            bannerMediaId: t.Optional(nullableId),
            status: t.Optional(collectionStatusSchema),
            variantIds: t.Optional(variantIds),
          },
          { minProperties: 1 },
        ),
        response: { 200: dataEnvelope(collectionDetailDtoSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          uc.deleteCollection,
          { id: params.id },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data };
      },
      {
        requirePermission: "collection.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    );
};
