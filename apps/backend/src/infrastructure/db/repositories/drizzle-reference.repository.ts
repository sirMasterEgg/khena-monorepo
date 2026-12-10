import { and, asc, eq } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type {
  DepartmentRepository,
  EmploymentTypeRepository,
} from "../../../domain/career/career.repository";
import type { DbExecutor } from "../executor";
import { notDeleted } from "../query-helpers";
import { departments, employmentTypes } from "../schema";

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

export class DrizzleDepartmentRepository implements DepartmentRepository {
  constructor(private readonly db: DbExecutor) {}
  list() {
    return listRefs(this.db, departments);
  }
  findById(id: string) {
    return findRef(this.db, departments, id);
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
}
