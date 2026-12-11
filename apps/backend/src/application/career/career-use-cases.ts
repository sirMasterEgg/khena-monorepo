import type { JobStatus } from "@khena/shared";
import type { Applicant } from "../../domain/career/applicant";
import { type Attachment, CV_MIME_TYPES, type PrivateFile } from "../../domain/career/attachment";
import type {
  ApplicantFilter,
  DepartmentRepository,
  EmploymentTypeRepository,
  JobPatch,
  JobRepository,
  NamedRefRepository,
} from "../../domain/career/career.repository";
import { isOpenForApplications, type Job, type NamedRef } from "../../domain/career/job";
import { normalizeEmail } from "../../domain/inquiry/inquiry";
import { applicationReceivedNotification } from "../../domain/notification/notification";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import { uniqueSlug } from "../../domain/shared/slug";
import type { StoredObject } from "../ports/file-storage.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import {
  discardObject,
  openAttachment,
  type PrivateAttachmentDeps,
  uploadPrivateFile,
} from "./private-attachment";

// ---------------------------------------------------------------------------------------------
// Daftar tetap

export class ListDepartmentsUseCase implements UseCase<undefined, NamedRef[]> {
  readonly name = "career.department.list";
  constructor(private readonly deps: { departments: DepartmentRepository }) {}
  execute() {
    return this.deps.departments.list();
  }
}

export class ListEmploymentTypesUseCase implements UseCase<undefined, NamedRef[]> {
  readonly name = "career.employment_type.list";
  constructor(private readonly deps: { employmentTypes: EmploymentTypeRepository }) {}
  execute() {
    return this.deps.employmentTypes.list();
  }
}

const MAX_REF_NAME = 120;

/** Nama referensi: dipangkas, tidak kosong, maksimal 120 karakter. */
function cleanRefName(raw: string): string {
  const name = raw.trim();
  if (name.length === 0) throw new BusinessRuleError("name is required");
  if (name.length > MAX_REF_NAME) throw new BusinessRuleError("name is too long");
  return name;
}

interface RefDeps {
  refs: NamedRefRepository;
  ids: IdGenerator;
}

/** `label` dipakai untuk pesan error (`<label> not found`), `action` untuk nama use case. */
interface RefKind {
  label: string;
  action: string;
}

async function assertRefNameFree(
  kind: RefKind,
  refs: NamedRefRepository,
  name: string,
  exceptId?: string,
) {
  const owner = await refs.findByName(name);
  if (owner && owner.id !== exceptId) throw new ConflictError(`${kind.label} name already exists`);
}

export class CreateNamedRefUseCase implements UseCase<{ name: string }, NamedRef> {
  readonly name: string;
  constructor(
    private readonly deps: RefDeps,
    private readonly kind: RefKind,
  ) {
    this.name = `career.${kind.action}.create`;
  }
  async execute(input: { name: string }, ctx: ActionContext): Promise<NamedRef> {
    const name = cleanRefName(input.name);
    await assertRefNameFree(this.kind, this.deps.refs, name);
    return this.deps.refs.create({ id: this.deps.ids.next(), name }, ctx.actor);
  }
}

export class UpdateNamedRefUseCase implements UseCase<{ id: string; name: string }, NamedRef> {
  readonly name: string;
  constructor(
    private readonly deps: RefDeps,
    private readonly kind: RefKind,
  ) {
    this.name = `career.${kind.action}.update`;
  }
  async execute(input: { id: string; name: string }, ctx: ActionContext): Promise<NamedRef> {
    const existing = await this.deps.refs.findById(input.id);
    if (!existing) throw new NotFoundError(`${this.kind.label} not found`);
    const name = cleanRefName(input.name);
    await assertRefNameFree(this.kind, this.deps.refs, name, existing.id);
    return this.deps.refs.update(existing.id, name, ctx.actor);
  }
}

export class DeleteNamedRefUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name: string;
  constructor(
    private readonly deps: RefDeps,
    private readonly kind: RefKind,
  ) {
    this.name = `career.${kind.action}.delete`;
  }
  async execute(input: { id: string }, ctx: ActionContext): Promise<{ id: string }> {
    const existing = await this.deps.refs.findById(input.id);
    if (!existing) throw new NotFoundError(`${this.kind.label} not found`);
    if ((await this.deps.refs.countActiveJobs(existing.id)) > 0) {
      throw new ConflictError(`${this.kind.label} is in use`);
    }
    await this.deps.refs.softDelete(existing.id, ctx.actor);
    return { id: existing.id };
  }
}

export const DEPARTMENT_KIND: RefKind = { label: "department", action: "department" };
export const EMPLOYMENT_TYPE_KIND: RefKind = {
  label: "employment type",
  action: "employment_type",
};

// ---------------------------------------------------------------------------------------------
// Lowongan (admin)

interface JobDeps {
  jobs: JobRepository;
  departments: DepartmentRepository;
  employmentTypes: EmploymentTypeRepository;
  ids: IdGenerator;
}

export interface CreateJobInput {
  jobTitle: string;
  departmentId: string;
  employmentTypeId: string;
  location: string;
  status: JobStatus;
  roleDescription: string;
  requirements: string;
  benefits?: string | null;
}

export type UpdateJobInput = Partial<CreateJobInput> & { id: string };

async function assertReferences(
  deps: Pick<JobDeps, "departments" | "employmentTypes">,
  departmentId: string | undefined,
  employmentTypeId: string | undefined,
): Promise<void> {
  if (departmentId !== undefined && !(await deps.departments.findById(departmentId))) {
    throw new NotFoundError("department not found");
  }
  if (employmentTypeId !== undefined && !(await deps.employmentTypes.findById(employmentTypeId))) {
    throw new NotFoundError("employment type not found");
  }
}

function required(value: string, field: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new BusinessRuleError(`${field} is required`);
  return trimmed;
}

function optionalText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export class CreateJobUseCase implements UseCase<CreateJobInput, Job> {
  readonly name = "career.job.create";
  constructor(private readonly deps: JobDeps) {}

  async execute(input: CreateJobInput, ctx: ActionContext): Promise<Job> {
    const title = required(input.jobTitle, "job title");
    await assertReferences(this.deps, input.departmentId, input.employmentTypeId);
    const slug = await uniqueSlug(title, (s) => this.deps.jobs.slugExists(s), "job");
    return this.deps.jobs.create(
      {
        id: this.deps.ids.next(),
        title,
        slug,
        departmentId: input.departmentId,
        employmentTypeId: input.employmentTypeId,
        location: required(input.location, "location"),
        status: input.status,
        roleDescription: required(input.roleDescription, "role description"),
        requirements: required(input.requirements, "requirements"),
        benefits: optionalText(input.benefits),
      },
      ctx.actor,
    );
  }
}

export class UpdateJobUseCase implements UseCase<UpdateJobInput, Job> {
  readonly name = "career.job.update";
  constructor(private readonly deps: JobDeps) {}

  async execute(input: UpdateJobInput, ctx: ActionContext): Promise<Job> {
    const existing = await this.deps.jobs.findById(input.id);
    if (!existing) throw new NotFoundError("job not found");
    await assertReferences(this.deps, input.departmentId, input.employmentTypeId);

    const patch: JobPatch = {};
    if (input.jobTitle !== undefined) {
      const title = required(input.jobTitle, "job title");
      patch.title = title;
      // Slug dibuat ulang hanya bila judul benar-benar berubah, supaya tautan lama tidak patah.
      if (title !== existing.title) {
        patch.slug = await uniqueSlug(
          title,
          (s) => this.deps.jobs.slugExists(s, existing.id),
          "job",
        );
      }
    }
    if (input.departmentId !== undefined) patch.departmentId = input.departmentId;
    if (input.employmentTypeId !== undefined) patch.employmentTypeId = input.employmentTypeId;
    if (input.location !== undefined) patch.location = required(input.location, "location");
    if (input.status !== undefined) patch.status = input.status;
    if (input.roleDescription !== undefined) {
      patch.roleDescription = required(input.roleDescription, "role description");
    }
    if (input.requirements !== undefined) {
      patch.requirements = required(input.requirements, "requirements");
    }
    if (input.benefits !== undefined) patch.benefits = optionalText(input.benefits);

    if (Object.keys(patch).length === 0) return existing;
    return this.deps.jobs.update(existing.id, patch, ctx.actor);
  }
}

export class ListJobsUseCase implements UseCase<PageQuery & { search?: string }, Paginated<Job>> {
  readonly name = "career.job.list";
  constructor(private readonly deps: { jobs: JobRepository }) {}
  execute(input: PageQuery & { search?: string }) {
    return this.deps.jobs.list(input);
  }
}

export class JobSummaryUseCase
  implements UseCase<undefined, { total: number; open: number; closed: number }>
{
  readonly name = "career.job.summary";
  constructor(private readonly deps: { jobs: JobRepository }) {}
  execute() {
    return this.deps.jobs.stats();
  }
}

export class GetJobUseCase implements UseCase<{ id: string }, Job> {
  readonly name = "career.job.get";
  constructor(private readonly deps: { jobs: JobRepository }) {}
  async execute(input: { id: string }) {
    const job = await this.deps.jobs.findById(input.id);
    if (!job) throw new NotFoundError("job not found");
    return job;
  }
}

export class DeleteJobUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "career.job.delete";
  constructor(private readonly deps: { jobs: JobRepository }) {}
  async execute(input: { id: string }, ctx: ActionContext) {
    if (!(await this.deps.jobs.findById(input.id))) throw new NotFoundError("job not found");
    await this.deps.jobs.softDelete(input.id, ctx.actor);
    return { id: input.id };
  }
}

// ---------------------------------------------------------------------------------------------
// Karier publik

export class ListPublicJobsUseCase implements UseCase<PageQuery, Paginated<Job>> {
  readonly name = "career.public_job.list";
  constructor(private readonly deps: { jobs: JobRepository }) {}
  execute(input: PageQuery) {
    return this.deps.jobs.listOpen(input);
  }
}

export class GetPublicJobUseCase implements UseCase<{ idOrSlug: string }, Job> {
  readonly name = "career.public_job.get";
  constructor(private readonly deps: { jobs: JobRepository }) {}
  async execute(input: { idOrSlug: string }) {
    const job = await this.deps.jobs.findOpenByIdOrSlug(input.idOrSlug);
    if (!job) throw new NotFoundError("job not found");
    return job;
  }
}

export interface ApplyInput {
  /** Kosong = lamaran spontan tanpa lowongan tertentu. */
  jobId?: string;
  name: string;
  email: string;
  phone: string;
  description?: string;
  cv?: PrivateFile;
}

interface ApplyDeps extends PrivateAttachmentDeps {
  jobs: JobRepository;
  uow: UnitOfWork;
}

/** Lamaran dari pengunjung (actor guest). Lowongan yang disebut harus `open`, selain itu 404. */
export class ApplyToJobUseCase implements UseCase<ApplyInput, { id: string }> {
  readonly name = "career.applicant.apply";
  constructor(private readonly deps: ApplyDeps) {}

  async execute(input: ApplyInput, ctx: ActionContext): Promise<{ id: string }> {
    const name = required(input.name, "name");
    const phone = required(input.phone, "phone");
    const email = normalizeEmail(input.email);
    if (!email) throw new BusinessRuleError("email is required");

    let jobTitle: string | null = null;
    if (input.jobId) {
      const job = await this.deps.jobs.findById(input.jobId);
      if (!job || !isOpenForApplications(job)) throw new NotFoundError("job not found");
      jobTitle = job.title;
    }

    const cv = input.cv
      ? await uploadPrivateFile(this.deps, input.cv, "applicants", CV_MIME_TYPES)
      : null;
    const id = this.deps.ids.next();
    try {
      await this.deps.uow.run(async (repos) => {
        if (cv) await repos.attachments.create(cv, ctx.actor);
        await repos.applicants.create(
          {
            id,
            jobId: input.jobId || null,
            name,
            email,
            phone,
            description: optionalText(input.description),
            cvAttachmentId: cv?.id ?? null,
          },
          ctx.actor,
        );
        await repos.notifications.create(
          applicationReceivedNotification(this.deps.ids.next(), { name, jobTitle }),
          ctx.actor,
        );
      });
    } catch (error) {
      if (cv) await discardObject(this.deps, cv.objectKey);
      throw error;
    }
    return { id };
  }
}

// ---------------------------------------------------------------------------------------------
// Pelamar (admin)

export class ListApplicantsUseCase implements UseCase<ApplicantFilter, Paginated<Applicant>> {
  readonly name = "career.applicant.list";
  constructor(private readonly deps: { uow: UnitOfWork }) {}
  execute(input: ApplicantFilter) {
    return this.deps.uow.run((repos) => repos.applicants.list(input));
  }
}

/**
 * Soft delete pelamar beserta baris CV-nya. File CV berisi data pribadi sehingga objeknya tetap
 * dihapus dari storage (seperti backend lama); kegagalan hapus objek hanya dicatat.
 */
export class DeleteApplicantUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "career.applicant.delete";
  constructor(private readonly deps: Pick<ApplyDeps, "uow" | "storage" | "logger">) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const cv = await this.deps.uow.run(async (repos) => {
      const applicant = await repos.applicants.findById(input.id);
      if (!applicant) throw new NotFoundError("applicant not found");
      await repos.applicants.softDelete(applicant.id, ctx.actor);
      if (applicant.cv) await repos.attachments.softDelete(applicant.cv.id, ctx.actor);
      return applicant.cv;
    });
    if (cv) await discardObject(this.deps, cv.objectKey);
    return { id: input.id };
  }
}

export class DownloadApplicantCvUseCase
  implements UseCase<{ id: string }, { attachment: Attachment; object: StoredObject }>
{
  readonly name = "career.applicant.download_cv";
  constructor(private readonly deps: Pick<ApplyDeps, "uow" | "storage">) {}

  async execute(input: { id: string }) {
    const applicant = await this.deps.uow.run((repos) => repos.applicants.findById(input.id));
    if (!applicant) throw new NotFoundError("applicant not found");
    if (!applicant.cv) throw new NotFoundError("cv not found");
    return openAttachment(this.deps.storage, applicant.cv);
  }
}
