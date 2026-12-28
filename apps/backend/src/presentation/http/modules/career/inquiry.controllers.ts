import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { adminSessionPlugin } from "../../plugins/admin-session.plugin";
import { admitPublicForm, createPublicFormLimiter } from "../../public-form";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import {
  dataEnvelope,
  errorEnvelope,
  errorResponses,
  listEnvelope,
  paginationQuery,
  toListBody,
  toPageQuery,
} from "../../schemas/common";
import { idParams } from "../access/access.schemas";
import { fileResponse, toInquiryDto, toLeadDto, toSubscriberDto } from "./career.mapper";
import { attachmentSchema, publicMessageSchema } from "./career.schemas";

const nullableString = t.Union([t.String(), t.Null()]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const inquirySchema = t.Object({
  id: t.String(),
  name: t.String(),
  email: t.String(),
  phone: t.String(),
  subject: t.String(),
  message: t.String(),
  attachment: t.Union([attachmentSchema, t.Null()]),
  readAt: nullableString,
  starredAt: nullableString,
  repliedAt: nullableString,
  createdAt: t.String(),
});

const leadSchema = t.Object({
  id: t.String(),
  firstName: t.String(),
  lastName: t.String(),
  email: t.String(),
  phone: nullableString,
  country: t.String(),
  industry: t.String(),
  marketingConsent: t.Boolean(),
  privacyConsent: t.Boolean(),
  createdAt: t.String(),
});

const subscriberSchema = t.Object({
  id: t.String(),
  email: t.String(),
  source: t.String(),
  createdAt: t.String(),
});

const deletedSchema = dataEnvelope(t.Object({ id: t.String() }));
const searchQuery = t.Object({
  ...paginationQuery,
  search: t.Optional(t.String({ maxLength: 100 })),
});

const publicUploadErrors = {
  ...errorResponses,
  413: errorEnvelope,
  415: errorEnvelope,
  429: errorEnvelope,
  503: errorEnvelope,
};

export const adminInquiryController = (c: Container) => {
  const uc = c.useCases.inquiry;
  return new Elysia({ name: "admin-inquiry-controller", prefix: "/admin/inquiries" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          uc.list,
          {
            ...toPageQuery(query),
            read: query.read,
            starred: query.starred,
            replied: query.replied,
            search: query.search,
          },
          contextOf(request),
        );
        return toListBody(result, toInquiryDto);
      },
      {
        requirePermission: "inquiry.read",
        query: t.Object({
          ...paginationQuery,
          read: t.Optional(t.BooleanString()),
          starred: t.Optional(t.BooleanString()),
          replied: t.Optional(t.BooleanString()),
          search: t.Optional(t.String({ maxLength: 100 })),
        }),
        response: { 200: listEnvelope(inquirySchema), ...errorResponses },
      },
    )
    .get(
      "/:id",
      async ({ params, request }) => ({
        data: toInquiryDto(
          await runAction(c.logger, uc.get, { id: params.id }, contextOf(request), {
            entityId: (x) => x.id,
          }),
        ),
      }),
      {
        requirePermission: "inquiry.read",
        params: idParams,
        response: { 200: dataEnvelope(inquirySchema), ...errorResponses },
      },
    )
    .get(
      "/:id/attachment",
      async ({ params, request }) => {
        const { attachment, object } = await runAction(
          c.logger,
          uc.downloadAttachment,
          { id: params.id },
          contextOf(request),
          { entityId: () => params.id },
        );
        // Respons sukses berupa file dikecualikan dari envelope (00 §4.3, K29).
        return fileResponse(object.body, attachment, object.sizeBytes);
      },
      { requirePermission: "inquiry.read", params: idParams },
    )
    .post(
      "/:id/read",
      async ({ params, request }) => ({
        data: toInquiryDto(
          await runAction(c.logger, uc.markRead, { id: params.id }, contextOf(request), {
            entityId: (x) => x.id,
          }),
        ),
      }),
      {
        requirePermission: "inquiry.update",
        params: idParams,
        response: { 200: dataEnvelope(inquirySchema), ...errorResponses },
      },
    )
    .post(
      "/:id/star",
      async ({ params, request }) => ({
        data: toInquiryDto(
          await runAction(c.logger, uc.toggleStar, { id: params.id }, contextOf(request), {
            entityId: (x) => x.id,
          }),
        ),
      }),
      {
        requirePermission: "inquiry.update",
        params: idParams,
        response: { 200: dataEnvelope(inquirySchema), ...errorResponses },
      },
    )
    .post(
      "/:id/reply",
      async ({ params, request }) => ({
        data: toInquiryDto(
          await runAction(c.logger, uc.markReplied, { id: params.id }, contextOf(request), {
            entityId: (x) => x.id,
          }),
        ),
      }),
      {
        requirePermission: "inquiry.update",
        params: idParams,
        response: { 200: dataEnvelope(inquirySchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ params, request }) => ({
        data: await runAction(c.logger, uc.delete, { id: params.id }, contextOf(request), {
          entityId: (x) => x.id,
        }),
      }),
      {
        requirePermission: "inquiry.delete",
        params: idParams,
        response: { 200: deletedSchema, ...errorResponses },
      },
    );
};

/** Form kontak publik (`POST /inquiries`, multipart, lampiran opsional). */
export const publicInquiryController = (c: Container) => {
  const limiter = createPublicFormLimiter();
  return new Elysia({ name: "public-inquiry-controller", prefix: "/inquiries" }).post(
    "/",
    async ({ body, request, server, set }) => {
      await admitPublicForm(c, limiter, request, server, body.email);
      await runAction(
        c.logger,
        c.useCases.inquiry.submit,
        {
          name: body.name,
          email: body.email,
          phone: body.phone,
          subject: body.subject,
          message: body.message,
          attachment: body.attachment
            ? {
                name: body.attachment.name,
                bytes: new Uint8Array(await body.attachment.arrayBuffer()),
              }
            : undefined,
        },
        contextOf(request),
        { entityId: (x) => x.id },
      );
      set.status = 201;
      return { data: { message: "inquiry sent successfully" } };
    },
    {
      body: t.Object({
        name: t.String({ minLength: 1, maxLength: 255 }),
        email: t.String({ format: "email", maxLength: 320 }),
        phone: t.String({ minLength: 1, maxLength: 30 }),
        subject: t.String({ minLength: 1, maxLength: 255 }),
        message: t.String({ minLength: 1, maxLength: 10000 }),
        attachment: t.Optional(t.File({ maxSize: MAX_UPLOAD_BYTES })),
      }),
      response: { 201: dataEnvelope(publicMessageSchema), ...publicUploadErrors },
    },
  );
};

/** Permintaan katalog (`POST /leads`, publik). */
export const publicLeadController = (c: Container) => {
  const limiter = createPublicFormLimiter();
  const short = (max: number) => t.String({ minLength: 1, maxLength: max });
  return new Elysia({ name: "public-lead-controller", prefix: "/leads" }).post(
    "/",
    async ({ body, request, server, set }) => {
      await admitPublicForm(c, limiter, request, server, body.email);
      await runAction(c.logger, c.useCases.marketing.createLead, body, contextOf(request), {
        entityId: (x) => x.id,
      });
      set.status = 201;
      return { data: { message: "request sent successfully" } };
    },
    {
      parse: "json",
      body: t.Object({
        firstName: short(120),
        lastName: short(120),
        email: t.String({ format: "email", maxLength: 320 }),
        phone: t.Optional(t.Union([t.String({ maxLength: 30 }), t.Null()])),
        country: short(120),
        industry: short(120),
        marketingConsent: t.Boolean(),
        // Wajib true: ditolak di use case dengan pesan khusus (bukan 422 skema).
        privacyConsent: t.Boolean(),
      }),
      response: {
        201: dataEnvelope(publicMessageSchema),
        ...errorResponses,
        429: errorEnvelope,
        503: errorEnvelope,
      },
    },
  );
};

/** Langganan newsletter (`POST /newsletter/subscribe`, publik). Selalu 200 untuk email yang sama. */
export const publicNewsletterController = (c: Container) => {
  const limiter = createPublicFormLimiter();
  return new Elysia({ name: "public-newsletter-controller", prefix: "/newsletter" }).post(
    "/subscribe",
    async ({ body, request, server }) => {
      await admitPublicForm(c, limiter, request, server, body.email);
      await runAction(c.logger, c.useCases.marketing.subscribe, body, contextOf(request));
      // Respons sama untuk email baru maupun yang sudah terdaftar: keberadaan email tidak bocor.
      return { data: { message: "subscribed successfully" } };
    },
    {
      parse: "json",
      body: t.Object({ email: t.String({ format: "email", maxLength: 320 }) }),
      response: {
        200: dataEnvelope(publicMessageSchema),
        ...errorResponses,
        429: errorEnvelope,
        503: errorEnvelope,
      },
    },
  );
};

export const adminLeadController = (c: Container) =>
  new Elysia({ name: "admin-lead-controller", prefix: "/admin/leads" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          c.useCases.marketing.listLeads,
          { ...toPageQuery(query), search: query.search },
          contextOf(request),
        );
        return toListBody(result, toLeadDto);
      },
      {
        requirePermission: "lead.read",
        query: searchQuery,
        response: { 200: listEnvelope(leadSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ params, request }) => ({
        data: await runAction(
          c.logger,
          c.useCases.marketing.deleteLead,
          { id: params.id },
          contextOf(request),
          { entityId: (x) => x.id },
        ),
      }),
      {
        requirePermission: "lead.delete",
        params: idParams,
        response: { 200: deletedSchema, ...errorResponses },
      },
    );

export const adminNewsletterController = (c: Container) =>
  new Elysia({ name: "admin-newsletter-controller", prefix: "/admin/newsletter-subscribers" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          c.useCases.marketing.listSubscribers,
          { ...toPageQuery(query), search: query.search },
          contextOf(request),
        );
        return toListBody(result, toSubscriberDto);
      },
      {
        requirePermission: "newsletter.read",
        query: searchQuery,
        response: { 200: listEnvelope(subscriberSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ params, request }) => ({
        data: await runAction(
          c.logger,
          c.useCases.marketing.deleteSubscriber,
          { id: params.id },
          contextOf(request),
          { entityId: (x) => x.id },
        ),
      }),
      {
        requirePermission: "newsletter.delete",
        params: idParams,
        response: { 200: deletedSchema, ...errorResponses },
      },
    );
