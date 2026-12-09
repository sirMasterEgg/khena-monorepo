import { isNull, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

/** Filter wajib di setiap query baca: baris yang belum di-soft delete. */
export function notDeleted(table: { deletedAt: PgColumn }) {
  return isNull(table.deletedAt);
}

/** Ekspresi count(*) bertipe number. */
export const countAll = sql<number>`cast(count(*) as integer)`;

/** Kode error Postgres untuk unique violation. */
export const PG_UNIQUE_VIOLATION = "23505";

/** Escape `%`, `_`, dan `\` dari input pencarian supaya tidak dianggap wildcard LIKE. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}
