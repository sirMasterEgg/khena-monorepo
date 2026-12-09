import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { adminSessionPlugin } from "../../plugins/admin-session.plugin";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import { dataEnvelope, errorResponses } from "../../schemas/common";
import { idParams, productImageDtoSchema } from "./catalog.schemas";

/** Respons upload mencakup 413 dan 415 selain error standar. */
const uploadErrors = {
  ...errorResponses,
  413: errorResponses[400],
  415: errorResponses[400],
};

export const adminProductImageController = (c: Container) => {
  const uc = c.useCases.catalog;
  return new Elysia({ name: "admin-product-image-controller", prefix: "/admin" })
    .use(adminSessionPlugin(c))
    .post(
      "/products/:id/images",
      async ({ params, body, request, status }) => {
        // `t.Files` memberi File[] tapi satu file tunggal bisa datang sebagai File: samakan bentuknya.
        const files = Array.isArray(body.files) ? body.files : [body.files];
        const images = await runAction(
          c.logger,
          uc.uploadProductImages,
          {
            productId: params.id,
            variantId: body.variantId ?? null,
            altText: body.altText ?? null,
            // Hanya isi file yang dipakai. `file.type` dari client TIDAK dipercaya (tipe dideteksi dari isi).
            files: await Promise.all(
              files.map(async (file) => ({
                bytes: new Uint8Array(await file.arrayBuffer()),
                originalName: file.name,
              })),
            ),
          },
          contextOf(request),
          { entityId: () => params.id },
        );
        return status(201, { data: images });
      },
      {
        requirePermission: "product.update",
        // multipart/form-data: tanpa `parse: "json"`. CSRF tetap wajib (otomatis dari guard).
        params: idParams,
        body: t.Object({
          files: t.Files({ minItems: 1, maxItems: 10 }),
          variantId: t.Optional(t.String({ format: "uuid" })),
          altText: t.Optional(t.String({ maxLength: 255 })),
        }),
        response: { 201: dataEnvelope(t.Array(productImageDtoSchema)), ...uploadErrors },
      },
    )
    .patch(
      "/product-images/:id",
      async ({ params, body, request }) => {
        const data = await runAction(
          c.logger,
          uc.updateProductImage,
          { id: params.id, ...body },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data };
      },
      {
        requirePermission: "product.update",
        parse: "json",
        params: idParams,
        body: t.Object(
          {
            altText: t.Optional(t.Union([t.String({ maxLength: 255 }), t.Null()])),
            sortOrder: t.Optional(t.Integer({ minimum: 0, maximum: 100000 })),
            variantId: t.Optional(t.Union([t.String({ format: "uuid" }), t.Null()])),
          },
          { minProperties: 1 },
        ),
        response: { 200: dataEnvelope(productImageDtoSchema), ...errorResponses },
      },
    )
    .delete(
      "/product-images/:id",
      async ({ params, request }) => {
        const data = await runAction(
          c.logger,
          uc.deleteProductImage,
          { id: params.id },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        return { data };
      },
      {
        requirePermission: "product.update",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    );
};
