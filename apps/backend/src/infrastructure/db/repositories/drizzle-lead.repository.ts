import { and, desc, eq, ilike, or } from "drizzle-orm";
import type { Lead } from "../../../domain/inquiry/inquiry";
import type { LeadRepository, NewLead } from "../../../domain/inquiry/inquiry.repository";
import type { Actor } from "../../../domain/shared/actor";
import { offsetOf, type PageQuery, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import { leads } from "../schema";

function toLead(row: typeof leads.$inferSelect): Lead {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    country: row.country,
    industry: row.industry,
    marketingConsent: row.marketingConsent,
    privacyConsent: row.privacyConsent,
    createdAt: row.createdAt,
  };
}

export class DrizzleLeadRepository implements LeadRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(leads)
      .where(and(eq(leads.id, id), notDeleted(leads)))
      .limit(1);
    return row ? toLead(row) : null;
  }

  async list(query: PageQuery & { search?: string }): Promise<Paginated<Lead>> {
    const pattern = query.search ? `%${escapeLike(query.search)}%` : null;
    const where = and(
      notDeleted(leads),
      pattern
        ? or(
            ilike(leads.firstName, pattern),
            ilike(leads.lastName, pattern),
            ilike(leads.email, pattern),
            ilike(leads.country, pattern),
            ilike(leads.industry, pattern),
          )
        : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(leads)
        .where(where)
        .orderBy(desc(leads.createdAt), desc(leads.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(leads).where(where),
    ]);
    return {
      items: rows.map(toLead),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewLead, actor: Actor) {
    await this.db.insert(leads).values({ ...data, ...auditInsert(actor) });
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(leads)
      .set(auditDelete(actor))
      .where(and(eq(leads.id, id), notDeleted(leads)));
  }
}
