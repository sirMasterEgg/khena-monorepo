import type { Repositories } from "../../../application/ports/unit-of-work.port";
import type { DbExecutor } from "../executor";

/**
 * Membuat SEMUA repository Drizzle yang terikat ke satu executor. Dipakai
 * container (executor = db) dan DrizzleUnitOfWork (executor = tx).
 * Setiap instruksi yang menambah repository wajib menambahkannya di sini.
 */
export function createRepositories(_executor: DbExecutor): Repositories {
  return {};
}
