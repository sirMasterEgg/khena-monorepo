import type { Page } from "../../src/domain/cms/page";
import type {
  NewPage,
  PageFilter,
  PagePatch,
  PageRepository,
} from "../../src/domain/cms/page.repository";
import { type Actor, actorToAuditString } from "../../src/domain/shared/actor";
import { NotFoundError } from "../../src/domain/shared/errors";

export class InMemoryPageRepository implements PageRepository {
  readonly rows: Page[] = [];
  private tick = Date.parse("2026-12-01T00:00:00.000Z");

  private now() {
    this.tick += 1;
    return new Date(this.tick);
  }

  async findById(id: string) {
    return this.rows.find((r) => r.id === id) ?? null;
  }

  async findByPageSection(page: string, section: string) {
    return this.rows.find((r) => r.page === page && r.section === section) ?? null;
  }

  async list(filter: PageFilter) {
    return this.rows
      .filter((r) => !filter.page || r.page === filter.page)
      .filter((r) => !filter.section || r.section === filter.section)
      .filter((r) => !filter.status || r.status === filter.status)
      .sort((a, b) => a.page.localeCompare(b.page) || a.section.localeCompare(b.section));
  }

  async create(data: NewPage, actor: Actor) {
    const by = actorToAuditString(actor);
    const at = this.now();
    const row: Page = { ...data, createdAt: at, createdBy: by, updatedAt: at, updatedBy: by };
    this.rows.push(row);
    return row;
  }

  async update(id: string, patch: PagePatch, actor: Actor) {
    const row = this.rows.find((r) => r.id === id);
    if (!row) throw new NotFoundError("page not found");
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.data !== undefined) row.data = patch.data;
    row.updatedBy = actorToAuditString(actor);
    row.updatedAt = this.now();
    return row;
  }
}
