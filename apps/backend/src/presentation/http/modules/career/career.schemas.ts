import { JOB_STATUSES } from "@khena/shared";
import { t } from "elysia";
import { literalUnion } from "../../schemas/common";

const nullableString = t.Union([t.String(), t.Null()]);
const audit = {
  createdAt: t.String(),
  createdBy: t.String(),
  updatedAt: t.String(),
  updatedBy: t.String(),
};

export const namedRefSchema = t.Object({ id: t.String(), name: t.String() });
export const jobStatusSchema = literalUnion(JOB_STATUSES);

export const jobSchema = t.Object({
  id: t.String(),
  jobTitle: t.String(),
  slug: t.String(),
  department: namedRefSchema,
  employmentType: namedRefSchema,
  location: t.String(),
  status: jobStatusSchema,
  roleDescription: t.String(),
  requirements: t.String(),
  benefits: nullableString,
  ...audit,
});

export const jobSummarySchema = t.Object({
  total: t.Number(),
  open: t.Number(),
  closed: t.Number(),
});

export const publicJobListItemSchema = t.Object({
  id: t.String(),
  slug: t.String(),
  positionTitle: t.String(),
  department: namedRefSchema,
  employmentType: namedRefSchema,
  location: t.String(),
});

export const publicJobDetailSchema = t.Object({
  id: t.String(),
  slug: t.String(),
  positionTitle: t.String(),
  department: namedRefSchema,
  employmentType: namedRefSchema,
  location: t.String(),
  roleDescription: t.String(),
  requirements: t.String(),
  benefits: nullableString,
});

export const attachmentSchema = t.Object({
  fileName: t.String(),
  mimeType: t.String(),
  sizeBytes: t.Number(),
});

export const applicantSchema = t.Object({
  id: t.String(),
  name: t.String(),
  email: t.String(),
  phone: t.String(),
  description: nullableString,
  job: t.Union([
    t.Object({
      id: t.String(),
      jobTitle: t.String(),
      department: namedRefSchema,
      employmentType: namedRefSchema,
    }),
    t.Null(),
  ]),
  cv: t.Union([attachmentSchema, t.Null()]),
  createdAt: t.String(),
});

export const publicMessageSchema = t.Object({ message: t.String() });

const text = (max: number) => t.String({ minLength: 1, maxLength: max });

export const createJobBody = t.Object({
  jobTitle: text(255),
  departmentId: t.String({ format: "uuid" }),
  employmentTypeId: t.String({ format: "uuid" }),
  location: text(255),
  status: jobStatusSchema,
  roleDescription: t.String({ minLength: 1, maxLength: 20000 }),
  requirements: t.String({ minLength: 1, maxLength: 20000 }),
  benefits: t.Optional(t.Union([t.String({ maxLength: 20000 }), t.Null()])),
});

export const updateJobBody = t.Object(
  {
    jobTitle: t.Optional(text(255)),
    departmentId: t.Optional(t.String({ format: "uuid" })),
    employmentTypeId: t.Optional(t.String({ format: "uuid" })),
    location: t.Optional(text(255)),
    status: t.Optional(jobStatusSchema),
    roleDescription: t.Optional(t.String({ minLength: 1, maxLength: 20000 })),
    requirements: t.Optional(t.String({ minLength: 1, maxLength: 20000 })),
    benefits: t.Optional(t.Union([t.String({ maxLength: 20000 }), t.Null()])),
  },
  { minProperties: 1 },
);
