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
import {
  fileResponse,
  toApplicantDto,
  toJobDto,
  toPublicJobDetail,
  toPublicJobListItem,
} from "./career.mapper";
import {
  applicantSchema,
  createJobBody,
  jobSchema,
  jobSummarySchema,
  namedRefSchema,
  publicJobDetailSchema,
  publicJobListItemSchema,
  publicMessageSchema,
  updateJobBody,
} from "./career.schemas";

/** Batas ukuran file di lapis skema; tipe asli dan ukuran dicek ulang di domain. */
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Respons unggahan publik mencakup 413 dan 415 serta 429 (rate limit). */
const publicUploadErrors = {
  ...errorResponses,
  413: errorEnvelope,
  415: errorEnvelope,
  429: errorEnvelope,
  503: errorEnvelope,
};

const namedRefBody = t.Object({ name: t.String({ minLength: 1, maxLength: 120 }) });
const deletedSchema = t.Object({ id: t.String() });

/** Department dan employment type: CRUD sederhana (`/admin/departments`, `/admin/employment-types`). */
export const adminReferenceController = (c: Container) => {
  const uc = c.useCases.career;
  return new Elysia({ name: "admin-reference-controller", prefix: "/admin" })
    .use(adminSessionPlugin(c))
    .get(
      "/departments",
      async ({ request }) => ({
        data: await runAction(c.logger, uc.listDepartments, undefined, contextOf(request)),
      }),
      {
        requirePermission: "department.read",
        response: { 200: dataEnvelope(t.Array(namedRefSchema)), ...errorResponses },
      },
    )
    .post(
      "/departments",
      async ({ body, request, set }) => {
        const data = await runAction(c.logger, uc.createDepartment, body, contextOf(request), {
          entityId: (x) => x.id,
        });
        set.status = 201;
        return { data };
      },
      {
        requirePermission: "department.create",
        parse: "json",
        body: namedRefBody,
        response: { 201: dataEnvelope(namedRefSchema), ...errorResponses },
      },
    )
    .patch(
      "/departments/:id",
      async ({ params, body, request }) => ({
        data: await runAction(
          c.logger,
          uc.updateDepartment,
          { id: params.id, name: body.name },
          contextOf(request),
          { entityId: (x) => x.id },
        ),
      }),
      {
        requirePermission: "department.update",
        parse: "json",
        params: idParams,
        body: namedRefBody,
        response: { 200: dataEnvelope(namedRefSchema), ...errorResponses },
      },
    )
    .delete(
      "/departments/:id",
      async ({ params, request }) => ({
        data: await runAction(
          c.logger,
          uc.deleteDepartment,
          { id: params.id },
          contextOf(request),
          {
            entityId: (x) => x.id,
          },
        ),
      }),
      {
        requirePermission: "department.delete",
        params: idParams,
        response: { 200: dataEnvelope(deletedSchema), ...errorResponses },
      },
    )
    .get(
      "/employment-types",
      async ({ request }) => ({
        data: await runAction(c.logger, uc.listEmploymentTypes, undefined, contextOf(request)),
      }),
      {
        requirePermission: "employment_type.read",
        response: { 200: dataEnvelope(t.Array(namedRefSchema)), ...errorResponses },
      },
    )
    .post(
      "/employment-types",
      async ({ body, request, set }) => {
        const data = await runAction(c.logger, uc.createEmploymentType, body, contextOf(request), {
          entityId: (x) => x.id,
        });
        set.status = 201;
        return { data };
      },
      {
        requirePermission: "employment_type.create",
        parse: "json",
        body: namedRefBody,
        response: { 201: dataEnvelope(namedRefSchema), ...errorResponses },
      },
    )
    .patch(
      "/employment-types/:id",
      async ({ params, body, request }) => ({
        data: await runAction(
          c.logger,
          uc.updateEmploymentType,
          { id: params.id, name: body.name },
          contextOf(request),
          { entityId: (x) => x.id },
        ),
      }),
      {
        requirePermission: "employment_type.update",
        parse: "json",
        params: idParams,
        body: namedRefBody,
        response: { 200: dataEnvelope(namedRefSchema), ...errorResponses },
      },
    )
    .delete(
      "/employment-types/:id",
      async ({ params, request }) => ({
        data: await runAction(
          c.logger,
          uc.deleteEmploymentType,
          { id: params.id },
          contextOf(request),
          { entityId: (x) => x.id },
        ),
      }),
      {
        requirePermission: "employment_type.delete",
        params: idParams,
        response: { 200: dataEnvelope(deletedSchema), ...errorResponses },
      },
    );
};

export const adminJobController = (c: Container) => {
  const uc = c.useCases.career;
  return new Elysia({ name: "admin-job-controller", prefix: "/admin/jobs" })
    .use(adminSessionPlugin(c))
    .post(
      "/",
      async ({ body, request, set }) => {
        const job = await runAction(c.logger, uc.createJob, body, contextOf(request), {
          entityId: (x) => x.id,
        });
        set.status = 201;
        return { data: toJobDto(job) };
      },
      {
        requirePermission: "job.create",
        parse: "json",
        body: createJobBody,
        response: { 201: dataEnvelope(jobSchema), ...errorResponses },
      },
    )
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          uc.listJobs,
          { ...toPageQuery(query), search: query.search },
          contextOf(request),
        );
        return toListBody(result, toJobDto);
      },
      {
        requirePermission: "job.read",
        query: t.Object({
          ...paginationQuery,
          search: t.Optional(t.String({ maxLength: 100 })),
        }),
        response: { 200: listEnvelope(jobSchema), ...errorResponses },
      },
    )
    .get(
      "/summary",
      async ({ request }) => ({
        data: await runAction(c.logger, uc.jobSummary, undefined, contextOf(request)),
      }),
      {
        requirePermission: "job.read",
        response: { 200: dataEnvelope(jobSummarySchema), ...errorResponses },
      },
    )
    .get(
      "/:id",
      async ({ params, request }) => ({
        data: toJobDto(
          await runAction(c.logger, uc.getJob, { id: params.id }, contextOf(request), {
            entityId: (x) => x.id,
          }),
        ),
      }),
      {
        requirePermission: "job.read",
        params: idParams,
        response: { 200: dataEnvelope(jobSchema), ...errorResponses },
      },
    )
    .patch(
      "/:id",
      async ({ params, body, request }) => ({
        data: toJobDto(
          await runAction(c.logger, uc.updateJob, { ...body, id: params.id }, contextOf(request), {
            entityId: (x) => x.id,
          }),
        ),
      }),
      {
        requirePermission: "job.update",
        parse: "json",
        params: idParams,
        body: updateJobBody,
        response: { 200: dataEnvelope(jobSchema), ...errorResponses },
      },
    )
    .delete(
      "/:id",
      async ({ params, request }) => ({
        data: await runAction(c.logger, uc.deleteJob, { id: params.id }, contextOf(request), {
          entityId: (x) => x.id,
        }),
      }),
      {
        requirePermission: "job.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    );
};

export const adminApplicantController = (c: Container) => {
  const uc = c.useCases.career;
  return new Elysia({ name: "admin-applicant-controller", prefix: "/admin/applicants" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          uc.listApplicants,
          {
            ...toPageQuery(query),
            jobId: query.job,
            departmentId: query.department,
            employmentTypeId: query.employmentType,
          },
          contextOf(request),
        );
        return toListBody(result, toApplicantDto);
      },
      {
        requirePermission: "applicant.read",
        query: t.Object({
          ...paginationQuery,
          job: t.Optional(t.String({ format: "uuid" })),
          department: t.Optional(t.String({ format: "uuid" })),
          employmentType: t.Optional(t.String({ format: "uuid" })),
        }),
        response: { 200: listEnvelope(applicantSchema), ...errorResponses },
      },
    )
    .get(
      "/:id/cv",
      async ({ params, request }) => {
        const { attachment, object } = await runAction(
          c.logger,
          uc.downloadApplicantCv,
          { id: params.id },
          contextOf(request),
          { entityId: () => params.id },
        );
        // Respons sukses berupa file dikecualikan dari envelope (00 §4.3, K29).
        return fileResponse(object.body, attachment, object.sizeBytes);
      },
      { requirePermission: "applicant.read", params: idParams },
    )
    .delete(
      "/:id",
      async ({ params, request }) => ({
        data: await runAction(c.logger, uc.deleteApplicant, { id: params.id }, contextOf(request), {
          entityId: (x) => x.id,
        }),
      }),
      {
        requirePermission: "applicant.delete",
        params: idParams,
        response: { 200: dataEnvelope(t.Object({ id: t.String() })), ...errorResponses },
      },
    );
};

/** Karier publik (`/careers`): hanya lowongan `open`; lamaran memakai actor `guest:<email>`. */
export const publicCareerController = (c: Container) => {
  const uc = c.useCases.career;
  const applyLimiter = createPublicFormLimiter();
  return new Elysia({ name: "public-career-controller", prefix: "/careers" })
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(
          c.logger,
          uc.listPublicJobs,
          toPageQuery(query),
          contextOf(request),
        );
        return toListBody(result, toPublicJobListItem);
      },
      {
        query: t.Object(paginationQuery),
        response: { 200: listEnvelope(publicJobListItemSchema), ...errorResponses },
      },
    )
    .post(
      "/apply",
      async ({ body, request, server, set }) => {
        await admitPublicForm(c, applyLimiter, request, server, body.email);
        await runAction(
          c.logger,
          uc.apply,
          {
            jobId: body.jobId?.trim() || undefined,
            name: body.name,
            email: body.email,
            phone: body.phone,
            description: body.description,
            // `file.type` dari client tidak dipercaya: tipe dideteksi dari isi di use case.
            cv: body.cv
              ? { name: body.cv.name, bytes: new Uint8Array(await body.cv.arrayBuffer()) }
              : undefined,
          },
          contextOf(request),
          { entityId: (x) => x.id },
        );
        set.status = 201;
        return { data: { message: "application sent successfully" } };
      },
      {
        // multipart/form-data: tanpa `parse: "json"`. Form lintas situs ditahan SameSite+CORS.
        body: t.Object({
          // Form multipart lazim mengirim field kosong: string kosong = lamaran spontan.
          jobId: t.Optional(t.String({ maxLength: 36 })),
          name: t.String({ minLength: 1, maxLength: 255 }),
          email: t.String({ format: "email", maxLength: 320 }),
          phone: t.String({ minLength: 1, maxLength: 30 }),
          description: t.Optional(t.String({ maxLength: 5000 })),
          cv: t.Optional(t.File({ maxSize: MAX_UPLOAD_BYTES })),
        }),
        response: { 201: dataEnvelope(publicMessageSchema), ...publicUploadErrors },
      },
    )
    .get(
      "/:idOrSlug",
      async ({ params, request }) => ({
        data: toPublicJobDetail(
          await runAction(
            c.logger,
            uc.getPublicJob,
            { idOrSlug: params.idOrSlug },
            contextOf(request),
          ),
        ),
      }),
      {
        params: t.Object({ idOrSlug: t.String({ minLength: 1, maxLength: 255 }) }),
        response: { 200: dataEnvelope(publicJobDetailSchema), ...errorResponses },
      },
    );
};
