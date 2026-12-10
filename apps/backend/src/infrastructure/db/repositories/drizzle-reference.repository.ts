import { and, asc, eq, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type {
  DepartmentRepository,
  EmploymentTypeRepository,
} from "../../../domain/career/career.repository";
import type { NamedRef } from "../../../domain/career/job";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, notDeleted } from "../query-helpers";
import { departments, employmentTypes, jobs } from "../schema";

type RefTable = typeof departments | typeof employmentTypes;

async function listRefs(db: DbExecutor, table: RefTable) {
  const rows = await db
    .select({ id: table.id, name: table.name })
    .from(table)
    .where(notDeleted(table))
    .orderBy(asc(table.name));
  return rows;
}

async function findRef(db: DbExecutor, table: RefTable, id: string) {
  const idColumn: PgColumn = table.id;
  const [row] = await db
    .select({ id: table.id, name: table.name })
    .from(table)
    .where(and(eq(idColumn, id), notDeleted(table)))
    .limit(1);
  return row ?? null;
}

async function findRefByName(db: DbExecutor, table: RefTable, name: string) {
  const [row] = await db
    .select({ id: table.id, name: table.name })
    .from(table)
    .where(and(sql`lower(${table.name}) = lower(${name})`, notDeleted(table)))
    .limit(1);
  return row ?? null;
}

async function createRef(db: DbExecutor, table: RefTable, data: NamedRef, actor: Actor) {
  const [row] = await db
    .insert(table)
    .values({ ...data, ...auditInsert(actor) })
    .returning({ id: table.id, name: table.name });
  if (!row) throw new Error("insert reference returned no row");
  return row;
}

async function updateRef(
  db: DbExecutor,
  table: RefTable,
  id: string,
  name: string,
  actor: Actor,
  notFound: string,
) {
  const idColumn: PgColumn = table.id;
  const [row] = await db
    .update(table)
    .set({ name, ...auditUpdate(actor) })
    .where(and(eq(idColumn, id), notDeleted(table)))
    .returning({ id: table.id, name: table.name });
  if (!row) throw new NotFoundError(notFound);
  return row;
}

async function deleteRef(db: DbExecutor, table: RefTable, id: string, actor: Actor) {
  const idColumn: PgColumn = table.id;
  await db
    .update(table)
    .set(auditDelete(actor))
    .where(and(eq(idColumn, id), notDeleted(table)));
}

export class DrizzleDepartmentRepository implements DepartmentRepository {
  constructor(private readonly db: DbExecutor) {}
  list() {
    return listRefs(this.db, departments);
  }
  findById(id: string) {
    return findRef(this.db, departments, id);
  }
  findByName(name: string) {
    return findRefByName(this.db, departments, name);
  }
  create(data: NamedRef, actor: Actor) {
    return createRef(this.db, departments, data, actor);
  }
  update(id: string, name: string, actor: Actor) {
    return updateRef(this.db, departments, id, name, actor, "department not found");
  }
  softDelete(id: string, actor: Actor) {
    return deleteRef(this.db, departments, id, actor);
  }
  async countActiveJobs(id: string) {
    const [row] = await this.db
      .select({ total: countAll })
      .from(jobs)
      .where(and(eq(jobs.departmentId, id), notDeleted(jobs)));
    return row?.total ?? 0;
  }
}

export class DrizzleEmploymentTypeRepository implements EmploymentTypeRepository {
  constructor(private readonly db: DbExecutor) {}
  list() {
    return listRefs(this.db, employmentTypes);
  }
  findById(id: string) {
    return findRef(this.db, employmentTypes, id);
  }
  findByName(name: string) {
    return findRefByName(this.db, employmentTypes, name);
  }
  create(data: NamedRef, actor: Actor) {
    return createRef(this.db, employmentTypes, data, actor);
  }
  update(id: string, name: string, actor: Actor) {
    return updateRef(this.db, employmentTypes, id, name, actor, "employment type not found");
  }
  softDelete(id: string, actor: Actor) {
    return deleteRef(this.db, employmentTypes, id, actor);
  }
  async countActiveJobs(id: string) {
    const [row] = await this.db
      .select({ total: countAll })
      .from(jobs)
      .where(and(eq(jobs.employmentTypeId, id), notDeleted(jobs)));
    return row?.total ?? 0;
  }
}
