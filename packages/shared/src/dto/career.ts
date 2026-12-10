import type { JobStatus } from "../enums";
import type { AuditDto } from "./access";

/** Department / employment type (dikelola admin lewat CRUD sederhana). */
export interface NamedRefDto {
  id: string;
  name: string;
}

/** Body POST dan PATCH department / employment type; nama unik tanpa membedakan huruf besar/kecil. */
export interface CreateNamedRefRequest {
  name: string;
}
export type UpdateNamedRefRequest = CreateNamedRefRequest;

export interface JobDto extends AuditDto {
  id: string;
  jobTitle: string;
  slug: string;
  department: NamedRefDto;
  employmentType: NamedRefDto;
  location: string;
  status: JobStatus;
  roleDescription: string;
  requirements: string;
  benefits: string | null;
}

export interface CreateJobRequest {
  jobTitle: string;
  departmentId: string;
  employmentTypeId: string;
  location: string;
  status: JobStatus;
  roleDescription: string;
  requirements: string;
  benefits?: string | null;
}

/** Slug dibuat ulang bila `jobTitle` berubah. */
export type UpdateJobRequest = Partial<CreateJobRequest>;

export interface JobSummaryDto {
  total: number;
  open: number;
  closed: number;
}

/** Item daftar lowongan untuk storefront (hanya `open`). */
export interface PublicJobListItemDto {
  id: string;
  slug: string;
  positionTitle: string;
  department: NamedRefDto;
  employmentType: NamedRefDto;
  location: string;
}

export interface PublicJobDetailDto extends PublicJobListItemDto {
  roleDescription: string;
  requirements: string;
  benefits: string | null;
}

/** Metadata file privat (CV / lampiran). Tidak pernah berisi URL: unduh lewat endpoint admin. */
export interface AttachmentDto {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ApplicantDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  description: string | null;
  /** Lowongan yang dilamar; null untuk lamaran spontan atau lowongan yang sudah dihapus. */
  job: {
    id: string;
    jobTitle: string;
    department: NamedRefDto;
    employmentType: NamedRefDto;
  } | null;
  cv: AttachmentDto | null;
  createdAt: string;
}

/** Respons sukses endpoint publik yang hanya menerima data (apply, inquiry, lead, newsletter). */
export interface PublicMessageDto {
  message: string;
}
