import type { JobStatus } from "@khena/shared";
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { auditColumns } from "./audit-columns";

/** File privat pengunjung (CV, lampiran pesan). Tidak pernah punya URL publik. */
export const attachments = pgTable("attachments", {
  id: uuid("id").primaryKey(),
  objectKey: varchar("object_key", { length: 500 }).notNull(),
  originalName: varchar("original_name", { length: 255 }).notNull(),
  mimeType: varchar("mime_type", { length: 100 }).notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  ...auditColumns,
});

export const departments = pgTable(
  "departments",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("departments_name_unique")
      .on(sql`lower(${t.name})`)
      .where(sql`${t.deletedAt} is null`),
  ],
);

export const employmentTypes = pgTable(
  "employment_types",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("employment_types_name_unique")
      .on(sql`lower(${t.name})`)
      .where(sql`${t.deletedAt} is null`),
  ],
);

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey(),
    title: varchar("title", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id),
    employmentTypeId: uuid("employment_type_id")
      .notNull()
      .references(() => employmentTypes.id),
    location: varchar("location", { length: 255 }).notNull(),
    status: varchar("status", { length: 30 }).notNull().$type<JobStatus>(),
    roleDescription: text("role_description").notNull(),
    requirements: text("requirements").notNull(),
    benefits: text("benefits"),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("jobs_slug_unique").on(t.slug).where(sql`${t.deletedAt} is null`),
    index("jobs_status_idx").on(t.status),
    index("jobs_department_id_idx").on(t.departmentId),
    index("jobs_employment_type_id_idx").on(t.employmentTypeId),
    index("jobs_deleted_at_idx").on(t.deletedAt),
  ],
);

export const applicants = pgTable(
  "applicants",
  {
    id: uuid("id").primaryKey(),
    jobId: uuid("job_id").references(() => jobs.id),
    name: varchar("name", { length: 255 }).notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    phone: varchar("phone", { length: 30 }).notNull(),
    description: text("description"),
    cvAttachmentId: uuid("cv_attachment_id").references(() => attachments.id),
    ...auditColumns,
  },
  (t) => [
    index("applicants_job_id_idx").on(t.jobId),
    index("applicants_created_at_idx").on(t.createdAt),
    index("applicants_deleted_at_idx").on(t.deletedAt),
  ],
);

export const inquiries = pgTable(
  "inquiries",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    phone: varchar("phone", { length: 30 }).notNull(),
    subject: varchar("subject", { length: 255 }).notNull(),
    message: text("message").notNull(),
    attachmentId: uuid("attachment_id").references(() => attachments.id),
    readAt: timestamp("read_at", { withTimezone: true }),
    starredAt: timestamp("starred_at", { withTimezone: true }),
    repliedAt: timestamp("replied_at", { withTimezone: true }),
    ...auditColumns,
  },
  (t) => [
    index("inquiries_created_at_idx").on(t.createdAt),
    index("inquiries_read_at_idx").on(t.readAt),
    index("inquiries_deleted_at_idx").on(t.deletedAt),
  ],
);

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey(),
    firstName: varchar("first_name", { length: 120 }).notNull(),
    lastName: varchar("last_name", { length: 120 }).notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    phone: varchar("phone", { length: 30 }),
    country: varchar("country", { length: 120 }).notNull(),
    industry: varchar("industry", { length: 120 }).notNull(),
    marketingConsent: boolean("marketing_consent").notNull(),
    privacyConsent: boolean("privacy_consent").notNull(),
    ...auditColumns,
  },
  (t) => [
    index("leads_created_at_idx").on(t.createdAt),
    index("leads_deleted_at_idx").on(t.deletedAt),
  ],
);

export const newsletterSubscribers = pgTable(
  "newsletter_subscribers",
  {
    id: uuid("id").primaryKey(),
    email: varchar("email", { length: 320 }).notNull(),
    source: varchar("source", { length: 30 }).notNull().default("footer"),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("newsletter_subscribers_email_unique")
      .on(t.email)
      .where(sql`${t.deletedAt} is null`),
    index("newsletter_subscribers_deleted_at_idx").on(t.deletedAt),
  ],
);
