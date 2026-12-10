import { and, desc, eq, isNull } from "drizzle-orm";
import type { Applicant } from "../../../domain/career/applicant";
import type {
  ApplicantFilter,
  ApplicantRepository,
  NewApplicant,
} from "../../../domain/career/career.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, notDeleted } from "../query-helpers";
import { applicants, attachments, departments, employmentTypes, jobs } from "../schema";

export class DrizzleApplicantRepository implements ApplicantRepository {
  constructor(private readonly db: DbExecutor) {}

  /** Pelamar dengan lowongan (bila masih ada) dan CV. Lowongan yang di-soft delete dianggap tidak ada. */
  private base() {
    return this.db
      .select({
        applicant: applicants,
        jobId: jobs.id,
        jobTitle: jobs.title,
        departmentId: departments.id,
        departmentName: departments.name,
        employmentTypeId: employmentTypes.id,
        employmentTypeName: employmentTypes.name,
        cvId: attachments.id,
        cvObjectKey: attachments.objectKey,
        cvOriginalName: attachments.originalName,
        cvMimeType: attachments.mimeType,
        cvSizeBytes: attachments.sizeBytes,
      })
      .from(applicants)
      .leftJoin(jobs, and(eq(applicants.jobId, jobs.id), isNull(jobs.deletedAt)))
      .leftJoin(departments, eq(jobs.departmentId, departments.id))
      .leftJoin(employmentTypes, eq(jobs.employmentTypeId, employmentTypes.id))
      .leftJoin(
        attachments,
        and(eq(applicants.cvAttachmentId, attachments.id), isNull(attachments.deletedAt)),
      );
  }

  async findById(id: string) {
    const [row] = await this.base()
      .where(and(eq(applicants.id, id), notDeleted(applicants)))
      .limit(1);
    return row ? toApplicant(row) : null;
  }

  async list(filter: ApplicantFilter): Promise<Paginated<Applicant>> {
    const where = and(
      notDeleted(applicants),
      filter.jobId ? eq(applicants.jobId, filter.jobId) : undefined,
      filter.departmentId ? eq(jobs.departmentId, filter.departmentId) : undefined,
      filter.employmentTypeId ? eq(jobs.employmentTypeId, filter.employmentTypeId) : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.base()
        .where(where)
        .orderBy(desc(applicants.createdAt), desc(applicants.id))
        .limit(filter.limit)
        .offset(offsetOf(filter)),
      this.db
        .select({ total: countAll })
        .from(applicants)
        .leftJoin(jobs, and(eq(applicants.jobId, jobs.id), isNull(jobs.deletedAt)))
        .where(where),
    ]);
    return {
      items: rows.map(toApplicant),
      total: counted?.total ?? 0,
      page: filter.page,
      limit: filter.limit,
    };
  }

  async create(data: NewApplicant, actor: Actor) {
    await this.db.insert(applicants).values({ ...data, ...auditInsert(actor) });
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(applicants)
      .set(auditDelete(actor))
      .where(and(eq(applicants.id, id), notDeleted(applicants)));
  }
}

type Row = Awaited<ReturnType<ReturnType<DrizzleApplicantRepository["base"]>["limit"]>>[number];

function toApplicant(row: Row): Applicant {
  const { applicant } = row;
  return {
    id: applicant.id,
    name: applicant.name,
    email: applicant.email,
    phone: applicant.phone,
    description: applicant.description,
    job:
      row.jobId && row.jobTitle !== null
        ? {
            id: row.jobId,
            title: row.jobTitle,
            department: { id: row.departmentId ?? "", name: row.departmentName ?? "" },
            employmentType: { id: row.employmentTypeId ?? "", name: row.employmentTypeName ?? "" },
          }
        : null,
    cv:
      row.cvId && row.cvObjectKey
        ? {
            id: row.cvId,
            objectKey: row.cvObjectKey,
            originalName: row.cvOriginalName ?? "file",
            mimeType: row.cvMimeType ?? "application/octet-stream",
            sizeBytes: row.cvSizeBytes ?? 0,
          }
        : null,
    createdAt: applicant.createdAt,
  };
}
