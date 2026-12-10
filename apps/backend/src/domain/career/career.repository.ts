import type { JobStatus } from "@khena/shared";
import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Applicant } from "./applicant";
import type { Attachment } from "./attachment";
import type { Job, NamedRef } from "./job";

/** Referensi bernama (departments, employment_types) yang dikelola admin. */
export interface NamedRefRepository {
  list(): Promise<NamedRef[]>;
  findById(id: string): Promise<NamedRef | null>;
  /** Tanpa membedakan huruf besar/kecil. */
  findByName(name: string): Promise<NamedRef | null>;
  create(data: NamedRef, actor: Actor): Promise<NamedRef>;
  update(id: string, name: string, actor: Actor): Promise<NamedRef>;
  softDelete(id: string, actor: Actor): Promise<void>;
  /** Jumlah lowongan aktif (belum dihapus) yang memakai referensi ini. */
  countActiveJobs(id: string): Promise<number>;
}
export type DepartmentRepository = NamedRefRepository;
export type EmploymentTypeRepository = NamedRefRepository;

export interface NewJob {
  id: string;
  title: string;
  slug: string;
  departmentId: string;
  employmentTypeId: string;
  location: string;
  status: JobStatus;
  roleDescription: string;
  requirements: string;
  benefits: string | null;
}

export type JobPatch = Partial<Omit<NewJob, "id">>;

export interface JobRepository {
  findById(id: string): Promise<Job | null>;
  /** Hanya lowongan `open`; `idOrSlug` boleh uuid atau slug. */
  findOpenByIdOrSlug(idOrSlug: string): Promise<Job | null>;
  /** true bila slug dipakai baris aktif lain (selain `excludeId`). */
  slugExists(slug: string, excludeId?: string): Promise<boolean>;
  list(query: PageQuery & { search?: string }): Promise<Paginated<Job>>;
  listOpen(query: PageQuery): Promise<Paginated<Job>>;
  stats(): Promise<{ total: number; open: number; closed: number }>;
  create(data: NewJob, actor: Actor): Promise<Job>;
  update(id: string, patch: JobPatch, actor: Actor): Promise<Job>;
  softDelete(id: string, actor: Actor): Promise<void>;
}

export interface NewAttachment {
  id: string;
  objectKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface AttachmentRepository {
  create(data: NewAttachment, actor: Actor): Promise<Attachment>;
  softDelete(id: string, actor: Actor): Promise<void>;
}

export interface NewApplicant {
  id: string;
  jobId: string | null;
  name: string;
  email: string;
  phone: string;
  description: string | null;
  cvAttachmentId: string | null;
}

export interface ApplicantFilter extends PageQuery {
  jobId?: string;
  departmentId?: string;
  employmentTypeId?: string;
}

export interface ApplicantRepository {
  findById(id: string): Promise<Applicant | null>;
  list(filter: ApplicantFilter): Promise<Paginated<Applicant>>;
  create(data: NewApplicant, actor: Actor): Promise<void>;
  softDelete(id: string, actor: Actor): Promise<void>;
}
