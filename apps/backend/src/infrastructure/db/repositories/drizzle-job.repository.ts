import { and, desc, eq, ilike, ne, or, sql } from "drizzle-orm";
import type { JobPatch, JobRepository, NewJob } from "../../../domain/career/career.repository";
import { isUuid, type Job } from "../../../domain/career/job";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type PageQuery, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import { departments, employmentTypes, jobs } from "../schema";

interface JobRow {
  job: typeof jobs.$inferSelect;
  departmentName: string;
  employmentTypeName: string;
}

function toJob({ job, departmentName, employmentTypeName }: JobRow): Job {
  return {
    id: job.id,
    title: job.title,
    slug: job.slug,
    department: { id: job.departmentId, name: departmentName },
    employmentType: { id: job.employmentTypeId, name: employmentTypeName },
    location: job.location,
    status: job.status,
    roleDescription: job.roleDescription,
    requirements: job.requirements,
    benefits: job.benefits,
    createdAt: job.createdAt,
    createdBy: job.createdBy,
    updatedAt: job.updatedAt,
    updatedBy: job.updatedBy,
  };
}

export class DrizzleJobRepository implements JobRepository {
  constructor(private readonly db: DbExecutor) {}

  /** Select dasar dengan nama department dan employment type. */
  private base() {
    return this.db
      .select({
        job: jobs,
        departmentName: departments.name,
        employmentTypeName: employmentTypes.name,
      })
      .from(jobs)
      .innerJoin(departments, eq(jobs.departmentId, departments.id))
      .innerJoin(employmentTypes, eq(jobs.employmentTypeId, employmentTypes.id));
  }

  async findById(id: string) {
    const [row] = await this.base()
      .where(and(eq(jobs.id, id), notDeleted(jobs)))
      .limit(1);
    return row ? toJob(row) : null;
  }

  async findOpenByIdOrSlug(idOrSlug: string) {
    const match = isUuid(idOrSlug) ? eq(jobs.id, idOrSlug) : eq(jobs.slug, idOrSlug);
    const [row] = await this.base()
      .where(and(match, eq(jobs.status, "open"), notDeleted(jobs)))
      .limit(1);
    return row ? toJob(row) : null;
  }

  async slugExists(slug: string, excludeId?: string) {
    const [row] = await this.db
      .select({ id: jobs.id })
      .from(jobs)
      .where(
        and(eq(jobs.slug, slug), notDeleted(jobs), excludeId ? ne(jobs.id, excludeId) : undefined),
      )
      .limit(1);
    return row !== undefined;
  }

  async list(query: PageQuery & { search?: string }): Promise<Paginated<Job>> {
    const pattern = query.search ? `%${escapeLike(query.search)}%` : null;
    const where = and(
      notDeleted(jobs),
      pattern
        ? or(
            ilike(jobs.title, pattern),
            ilike(jobs.location, pattern),
            ilike(departments.name, pattern),
          )
        : undefined,
    );
    return this.page(where, query);
  }

  listOpen(query: PageQuery): Promise<Paginated<Job>> {
    return this.page(and(notDeleted(jobs), eq(jobs.status, "open")), query);
  }

  private async page(where: ReturnType<typeof and>, query: PageQuery): Promise<Paginated<Job>> {
    const [rows, [counted]] = await Promise.all([
      this.base()
        .where(where)
        .orderBy(desc(jobs.createdAt), desc(jobs.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db
        .select({ total: countAll })
        .from(jobs)
        .innerJoin(departments, eq(jobs.departmentId, departments.id))
        .where(where),
    ]);
    return {
      items: rows.map(toJob),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async stats() {
    const [row] = await this.db
      .select({
        total: countAll,
        open: sql<number>`cast(count(*) filter (where ${jobs.status} = 'open') as integer)`,
        closed: sql<number>`cast(count(*) filter (where ${jobs.status} = 'closed') as integer)`,
      })
      .from(jobs)
      .where(notDeleted(jobs));
    return { total: row?.total ?? 0, open: row?.open ?? 0, closed: row?.closed ?? 0 };
  }

  async create(data: NewJob, actor: Actor) {
    await this.db.insert(jobs).values({ ...data, ...auditInsert(actor) });
    const created = await this.findById(data.id);
    if (!created) throw new Error("insert job returned no row");
    return created;
  }

  async update(id: string, patch: JobPatch, actor: Actor) {
    await this.db
      .update(jobs)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(jobs.id, id), notDeleted(jobs)));
    const updated = await this.findById(id);
    if (!updated) throw new Error("update job returned no row");
    return updated;
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(jobs)
      .set(auditDelete(actor))
      .where(and(eq(jobs.id, id), notDeleted(jobs)));
  }
}
