import type {
  ApplicantDto,
  AttachmentDto,
  InquiryDto,
  JobDto,
  LeadDto,
  NewsletterSubscriberDto,
  PublicJobDetailDto,
  PublicJobListItemDto,
} from "@khena/shared";
import type { Applicant } from "../../../../domain/career/applicant";
import type { Attachment } from "../../../../domain/career/attachment";
import type { Job } from "../../../../domain/career/job";
import type { Inquiry, Lead, NewsletterSubscriber } from "../../../../domain/inquiry/inquiry";

/** Metadata file saja: objectKey dan URL tidak pernah keluar dari backend. */
export function toAttachmentDto(attachment: Attachment | null): AttachmentDto | null {
  return attachment
    ? {
        fileName: attachment.originalName,
        mimeType: attachment.mimeType,
        sizeBytes: attachment.sizeBytes,
      }
    : null;
}

export function toJobDto(job: Job): JobDto {
  return {
    id: job.id,
    jobTitle: job.title,
    slug: job.slug,
    department: job.department,
    employmentType: job.employmentType,
    location: job.location,
    status: job.status,
    roleDescription: job.roleDescription,
    requirements: job.requirements,
    benefits: job.benefits,
    createdAt: job.createdAt.toISOString(),
    createdBy: job.createdBy,
    updatedAt: job.updatedAt.toISOString(),
    updatedBy: job.updatedBy,
  };
}

export function toPublicJobListItem(job: Job): PublicJobListItemDto {
  return {
    id: job.id,
    slug: job.slug,
    positionTitle: job.title,
    department: job.department,
    employmentType: job.employmentType,
    location: job.location,
  };
}

export function toPublicJobDetail(job: Job): PublicJobDetailDto {
  return {
    ...toPublicJobListItem(job),
    roleDescription: job.roleDescription,
    requirements: job.requirements,
    benefits: job.benefits,
  };
}

export function toApplicantDto(applicant: Applicant): ApplicantDto {
  return {
    id: applicant.id,
    name: applicant.name,
    email: applicant.email,
    phone: applicant.phone,
    description: applicant.description,
    job: applicant.job
      ? {
          id: applicant.job.id,
          jobTitle: applicant.job.title,
          department: applicant.job.department,
          employmentType: applicant.job.employmentType,
        }
      : null,
    cv: toAttachmentDto(applicant.cv),
    createdAt: applicant.createdAt.toISOString(),
  };
}

const iso = (date: Date | null) => (date ? date.toISOString() : null);

export function toInquiryDto(inquiry: Inquiry): InquiryDto {
  return {
    id: inquiry.id,
    name: inquiry.name,
    email: inquiry.email,
    phone: inquiry.phone,
    subject: inquiry.subject,
    message: inquiry.message,
    attachment: toAttachmentDto(inquiry.attachment),
    readAt: iso(inquiry.readAt),
    starredAt: iso(inquiry.starredAt),
    repliedAt: iso(inquiry.repliedAt),
    createdAt: inquiry.createdAt.toISOString(),
  };
}

export function toLeadDto(lead: Lead): LeadDto {
  return { ...lead, createdAt: lead.createdAt.toISOString() };
}

export function toSubscriberDto(subscriber: NewsletterSubscriber): NewsletterSubscriberDto {
  return { ...subscriber, createdAt: subscriber.createdAt.toISOString() };
}

/** Respons file privat: nama asli disanitasi di domain; `Content-Type` dari hasil deteksi isi. */
export function fileResponse(
  body: ReadableStream<Uint8Array>,
  attachment: Attachment,
  sizeBytes: number,
): Response {
  return new Response(body, {
    headers: {
      "Content-Type": attachment.mimeType,
      "Content-Length": String(sizeBytes),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
