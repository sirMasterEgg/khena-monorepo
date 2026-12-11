import { SYSTEM_ACTOR } from "../../src/domain/shared/actor";
import { loadConfig } from "../../src/infrastructure/config/env";
import { createDb } from "../../src/infrastructure/db/client";
import { DrizzleUnitOfWork } from "../../src/infrastructure/db/drizzle-unit-of-work";
import { createRepositories } from "../../src/infrastructure/db/repositories";
import { InMemoryNotificationHub } from "../../src/infrastructure/notification/in-memory-notification-hub";
import { InMemoryLogger } from "../fakes/in-memory-logger";

/**
 * Konteks integration test: koneksi ke DB `khena_test` (bukan DB dev). Menolak jalan kalau
 * bukan mode test, supaya integration test tidak pernah menulis ke DB dev/production.
 */
export function createIntegrationContext() {
  const config = loadConfig();
  if (config.nodeEnv !== "test") {
    throw new Error(
      "integration test harus dijalankan dengan .env.test (bun run test:integration)",
    );
  }
  const { db, pool } = createDb(config.databaseUrl);
  return {
    config,
    db,
    pool,
    repos: createRepositories(db),
    uow: new DrizzleUnitOfWork(db, new InMemoryNotificationHub(new InMemoryLogger())),
    actor: SYSTEM_ACTOR,
  };
}

/** Akhiran unik supaya test bisa diulang tanpa reset DB. */
export function unique(): string {
  return Bun.randomUUIDv7().slice(-12);
}
