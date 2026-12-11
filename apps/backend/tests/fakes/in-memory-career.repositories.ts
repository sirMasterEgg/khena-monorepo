import type { Applicant } from "../../src/domain/career/applicant";
import type { Attachment } from "../../src/domain/career/attachment";
import type {
  ApplicantFilter,
  ApplicantRepository,
  AttachmentRepository,
  JobPatch,
  JobRepository,
  NamedRefRepository,
  NewApplicant,
  NewAttachment,
  NewJob,
} from "../../src/domain/career/career.repository";
import { isUuid, type Job, type NamedRef } from "../../src/domain/career/job";
import {
  type Inquiry,
  type Lead,
  type NewsletterSubscriber,
  normalizeEmail,
} from "../../src/domain/inquiry/inquiry";
import type {
  InquiryFilter,
  InquiryPatch,
  InquiryRepository,
  LeadRepository,
  NewInquiry,
  NewLead,
  NewNewsletterSubscriber,
  NewsletterRepository,
} from "../../src/domain/inquiry/inquiry.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { NotFoundError } from "../../src/domain/shared/errors";
import { offsetOf, type PageQuery, type Paginated } from "../../src/domain/shared/pagination";

/** Jam deterministik: setiap tulis memajukan 1 ms supaya urutan createdAt stabil. */
class Ticker {
  private tick = Date.parse("2026-12-01T00:00:00.000Z");
  now() {
    this.tick += 1;
    return new Date(this.tick);
  }
}

function paginate<T>(all: T[], query: PageQuery): Paginated<T> {
  return {
    items: all.slice(offsetOf(query), offsetOf(query) + query.limit),
    total: all.length,
    page: query.page,
    limit: query.limit,
  };
}

const newestFirst = <T extends { createdAt: Date }>(a: T, b: T) =>
  b.createdAt.getTime() - a.createdAt.getTime();

/** Department / employment type; `seed` untuk data awal, `usage` menghitung lowongan yang memakai. */
export class InMemoryNamedRefRepository implements NamedRefRepository {
  readonly rows: NamedRef[] = [];
  /** Diisi fake-access setelah repository lowongan dibuat. */
  usage: (id: string) => number = () => 0;
  readonly deleted: string[] = [];
  readonly actors: string[] = [];

  seed(name: string): NamedRef {
    const row = { id: crypto.randomUUID(), name };
    this.rows.push(row);
    return row;
  }

  async list() {
    return [...this.rows].sort((a, b) => a.name.localeCompare(b.name));
  }

  async findById(id: string) {
    return this.rows.find((r) => r.id === id) ?? null;
  }

  async findByName(name: string) {
    return this.rows.find((r) => r.name.toLowerCase() === name.toLowerCase()) ?? null;
  }

  async create(data: NamedRef, actor: Actor) {
    this.actors.push(actorToAuditString(actor));
    this.rows.push({ ...data });
    return { ...data };
  }

  async update(id: string, name: string, actor: Actor) {
    const row = this.rows.find((r) => r.id === id);
    if (!row) throw new NotFoundError("reference not found");
    this.actors.push(actorToAuditString(actor));
    row.name = name;
    return { ...row };
  }

  async softDelete(id: string, actor: Actor) {
    this.actors.push(actorToAuditString(actor));
    this.deleted.push(id);
    const index = this.rows.findIndex((r) => r.id === id);
    if (index >= 0) this.rows.splice(index, 1);
  }

  async countActiveJobs(id: string) {
    return this.usage(id);
  }
}

interface StoredJob extends Job {
  deleted: boolean;
}

export class InMemoryJobRepository implements JobRepository {
  readonly rows: StoredJob[] = [];
  private readonly clock = new Ticker();

  constructor(
    private readonly departments: InMemoryNamedRefRepository,
    private readonly employmentTypes: InMemoryNamedRefRepository,
  ) {}

  private active() {
    return this.rows.filter((r) => !r.deleted);
  }

  private view(row: StoredJob): Job {
    const { deleted: _deleted, ...rest } = row;
    return rest;
  }

  async findById(id: string) {
    const row = this.active().find((r) => r.id === id);
    return row ? this.view(row) : null;
  }

  async findOpenByIdOrSlug(idOrSlug: string) {
    const row = this.active().find(
      (r) => r.status === "open" && (isUuid(idOrSlug) ? r.id === idOrSlug : r.slug === idOrSlug),
    );
    return row ? this.view(row) : null;
  }

  async slugExists(slug: string, excludeId?: string) {
    return this.active().some((r) => r.slug === slug && r.id !== excludeId);
  }

  async list(query: PageQuery & { search?: string }) {
    const search = query.search?.toLowerCase();
    const all = this.active()
      .filter(
        (r) =>
          !search ||
          [r.title, r.location, r.department.name].some((v) => v.toLowerCase().includes(search)),
      )
      .sort(newestFirst)
      .map((r) => this.view(r));
    return paginate(all, query);
  }

  async listOpen(query: PageQuery) {
    const all = this.active()
      .filter((r) => r.status === "open")
      .sort(newestFirst)
      .map((r) => this.view(r));
    return paginate(all, query);
  }

  async stats() {
    const rows = this.active();
    return {
      total: rows.length,
      open: rows.filter((r) => r.status === "open").length,
      closed: rows.filter((r) => r.status === "closed").length,
    };
  }

  async create(data: NewJob, actor: Actor) {
    const by = actorToAuditString(actor);
    const at = this.clock.now();
    const department = await this.departments.findById(data.departmentId);
    const employmentType = await this.employmentTypes.findById(data.employmentTypeId);
    if (!department || !employmentType) throw new Error("foreign key violation");
    const { departmentId: _d, employmentTypeId: _e, ...rest } = data;
    const row: StoredJob = {
      ...rest,
      department,
      employmentType,
      createdAt: at,
      createdBy: by,
      updatedAt: at,
      updatedBy: by,
      deleted: false,
    };
    this.rows.push(row);
    return this.view(row);
  }

  async update(id: string, patch: JobPatch, actor: Actor) {
    const row = this.active().find((r) => r.id === id);
    if (!row) throw new NotFoundError("job not found");
    const { departmentId, employmentTypeId, ...rest } = patch;
    Object.assign(row, rest, { updatedAt: this.clock.now(), updatedBy: actorToAuditString(actor) });
    if (departmentId) {
      const department = await this.departments.findById(departmentId);
      if (department) row.department = department;
    }
    if (employmentTypeId) {
      const employmentType = await this.employmentTypes.findById(employmentTypeId);
      if (employmentType) row.employmentType = employmentType;
    }
    return this.view(row);
  }

  async softDelete(id: string) {
    const row = this.active().find((r) => r.id === id);
    if (row) row.deleted = true;
  }
}

export class InMemoryAttachmentRepository implements AttachmentRepository {
  readonly rows: (Attachment & { deleted: boolean; createdBy: string })[] = [];

  async create(data: NewAttachment, actor: Actor) {
    this.rows.push({ ...data, deleted: false, createdBy: actorToAuditString(actor) });
    return { ...data };
  }

  async softDelete(id: string) {
    const row = this.rows.find((r) => r.id === id);
    if (row) row.deleted = true;
  }

  find(id: string | null): Attachment | null {
    const row = this.rows.find((r) => r.id === id && !r.deleted);
    if (!row) return null;
    const { deleted: _deleted, createdBy: _by, ...rest } = row;
    return rest;
  }
}

interface StoredApplicant extends NewApplicant {
  createdAt: Date;
  createdBy: string;
  deleted: boolean;
  deletedBy: string | null;
}

export class InMemoryApplicantRepository implements ApplicantRepository {
  readonly rows: StoredApplicant[] = [];
  private readonly clock = new Ticker();

  constructor(
    private readonly jobs: InMemoryJobRepository,
    private readonly attachments: InMemoryAttachmentRepository,
  ) {}

  private view(row: StoredApplicant): Applicant {
    const job = this.jobs.rows.find((j) => j.id === row.jobId && !j.deleted);
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      description: row.description,
      job: job
        ? {
            id: job.id,
            title: job.title,
            department: job.department,
            employmentType: job.employmentType,
          }
        : null,
      cv: this.attachments.find(row.cvAttachmentId),
      createdAt: row.createdAt,
    };
  }

  async findById(id: string) {
    const row = this.rows.find((r) => r.id === id && !r.deleted);
    return row ? this.view(row) : null;
  }

  async list(filter: ApplicantFilter) {
    const all = this.rows
      .filter((r) => !r.deleted)
      .map((r) => ({ row: r, view: this.view(r) }))
      .filter(({ row }) => !filter.jobId || row.jobId === filter.jobId)
      .filter(({ view }) => !filter.departmentId || view.job?.department.id === filter.departmentId)
      .filter(
        ({ view }) =>
          !filter.employmentTypeId || view.job?.employmentType.id === filter.employmentTypeId,
      )
      .map(({ view }) => view)
      .sort(newestFirst);
    return paginate(all, filter);
  }

  async create(data: NewApplicant, actor: Actor) {
    this.rows.push({
      ...data,
      createdAt: this.clock.now(),
      createdBy: actorToAuditString(actor),
      deleted: false,
      deletedBy: null,
    });
  }

  async softDelete(id: string, actor: Actor) {
    const row = this.rows.find((r) => r.id === id && !r.deleted);
    if (row) {
      row.deleted = true;
      row.deletedBy = actorToAuditString(actor);
    }
  }
}

interface StoredInquiry extends NewInquiry {
  createdAt: Date;
  createdBy: string;
  readAt: Date | null;
  starredAt: Date | null;
  repliedAt: Date | null;
  deleted: boolean;
}

export class InMemoryInquiryRepository implements InquiryRepository {
  readonly rows: StoredInquiry[] = [];
  private readonly clock = new Ticker();

  constructor(private readonly attachments: InMemoryAttachmentRepository) {}

  private view(row: StoredInquiry): Inquiry {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      subject: row.subject,
      message: row.message,
      attachment: this.attachments.find(row.attachmentId),
      readAt: row.readAt,
      starredAt: row.starredAt,
      repliedAt: row.repliedAt,
      createdAt: row.createdAt,
    };
  }

  async findById(id: string) {
    const row = this.rows.find((r) => r.id === id && !r.deleted);
    return row ? this.view(row) : null;
  }

  async list(filter: InquiryFilter) {
    const search = filter.search?.toLowerCase();
    const all = this.rows
      .filter((r) => !r.deleted)
      .filter((r) => filter.read === undefined || (r.readAt !== null) === filter.read)
      .filter((r) => filter.starred === undefined || (r.starredAt !== null) === filter.starred)
      .filter((r) => filter.replied === undefined || (r.repliedAt !== null) === filter.replied)
      .filter(
        (r) =>
          !search || [r.name, r.email, r.subject].some((v) => v.toLowerCase().includes(search)),
      )
      .map((r) => this.view(r))
      .sort(newestFirst);
    return paginate(all, filter);
  }

  async countUnread() {
    return this.rows.filter((r) => !r.deleted && r.readAt === null).length;
  }

  async create(data: NewInquiry, actor: Actor) {
    this.rows.push({
      ...data,
      createdAt: this.clock.now(),
      createdBy: actorToAuditString(actor),
      readAt: null,
      starredAt: null,
      repliedAt: null,
      deleted: false,
    });
  }

  async update(id: string, patch: InquiryPatch) {
    const row = this.rows.find((r) => r.id === id && !r.deleted);
    if (!row) throw new NotFoundError("inquiry not found");
    Object.assign(row, patch);
    return this.view(row);
  }

  async softDelete(id: string) {
    const row = this.rows.find((r) => r.id === id && !r.deleted);
    if (row) row.deleted = true;
  }
}

interface StoredLead extends NewLead {
  createdAt: Date;
  createdBy: string;
  deleted: boolean;
}

export class InMemoryLeadRepository implements LeadRepository {
  readonly rows: StoredLead[] = [];
  private readonly clock = new Ticker();

  private view(row: StoredLead): Lead {
    const { createdBy: _by, deleted: _deleted, ...rest } = row;
    return rest;
  }

  async findById(id: string) {
    const row = this.rows.find((r) => r.id === id && !r.deleted);
    return row ? this.view(row) : null;
  }

  async list(query: PageQuery & { search?: string }) {
    const search = query.search?.toLowerCase();
    const all = this.rows
      .filter((r) => !r.deleted)
      .filter(
        (r) =>
          !search ||
          [r.firstName, r.lastName, r.email, r.country, r.industry].some((v) =>
            v.toLowerCase().includes(search),
          ),
      )
      .map((r) => this.view(r))
      .sort(newestFirst);
    return paginate(all, query);
  }

  async create(data: NewLead, actor: Actor) {
    this.rows.push({
      ...data,
      createdAt: this.clock.now(),
      createdBy: actorToAuditString(actor),
      deleted: false,
    });
  }

  async softDelete(id: string) {
    const row = this.rows.find((r) => r.id === id && !r.deleted);
    if (row) row.deleted = true;
  }
}

interface StoredSubscriber extends NewNewsletterSubscriber {
  createdAt: Date;
  createdBy: string;
  deleted: boolean;
}

export class InMemoryNewsletterRepository implements NewsletterRepository {
  readonly rows: StoredSubscriber[] = [];
  private readonly clock = new Ticker();

  private view(row: StoredSubscriber): NewsletterSubscriber {
    return { id: row.id, email: row.email, source: row.source, createdAt: row.createdAt };
  }

  async findById(id: string) {
    const row = this.rows.find((r) => r.id === id && !r.deleted);
    return row ? this.view(row) : null;
  }

  async list(query: PageQuery & { search?: string }) {
    const search = query.search?.toLowerCase();
    const all = this.rows
      .filter((r) => !r.deleted)
      .filter((r) => !search || r.email.includes(search))
      .map((r) => this.view(r))
      .sort(newestFirst);
    return paginate(all, query);
  }

  async isSubscribed(email: string) {
    const normalized = normalizeEmail(email);
    return this.rows.some((r) => !r.deleted && r.email === normalized);
  }

  async createIfAbsent(data: NewNewsletterSubscriber, actor: Actor) {
    if (this.rows.some((r) => !r.deleted && r.email === data.email)) return false;
    this.rows.push({
      ...data,
      createdAt: this.clock.now(),
      createdBy: actorToAuditString(actor),
      deleted: false,
    });
    return true;
  }

  async softDelete(id: string) {
    const row = this.rows.find((r) => r.id === id && !r.deleted);
    if (row) row.deleted = true;
  }
}
