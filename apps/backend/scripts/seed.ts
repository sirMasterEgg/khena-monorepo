/**
 *   bun run --cwd apps/backend seed            # data wajib
 *   bun run --cwd apps/backend seed --sample   # + data contoh katalog (instruksi 05)
 * Idempoten: aman dijalankan berkali-kali. Juga diekspor sebagai fungsi `seed()` untuk reset-test-db.ts.
 */
import { ALL_PERMISSION_CODES } from "@khena/shared";
import { createContainer } from "../src/container";
import { SYSTEM_ACTOR } from "../src/domain/shared/actor";
import { loadConfig } from "../src/infrastructure/config/env";
import { createDb } from "../src/infrastructure/db/client";
import { DrizzleUnitOfWork } from "../src/infrastructure/db/drizzle-unit-of-work";
import { createRepositories } from "../src/infrastructure/db/repositories";
import { runAction } from "../src/presentation/http/run-action";

const OWNER_ROLE_NAME = "Owner";
const SUPER_ADMIN = { name: "Super Admin", email: "admin@khena.local", password: "password123" };

export async function seed(options: { sample: boolean }): Promise<void> {
  const config = loadConfig();
  const container = await createContainer(config);
  const { db, pool } = createDb(config.databaseUrl);
  const repos = createRepositories(db);
  const uow = new DrizzleUnitOfWork(db);
  const ctx = { actor: SYSTEM_ACTOR, requestId: "seed" };
  const log = (message: string) => process.stdout.write(`seed: ${message}\n`);

  try {
    // 1. Permission dari registry.
    const synced = await runAction(
      container.logger,
      container.useCases.access.syncPermissions,
      undefined,
      ctx,
    );
    log(`permission baru: ${synced.inserted}`);

    // 2. Role Owner (sistem) dengan SEMUA permission. Use case menolak mengubah role sistem, jadi
    // seeder memakai repository langsung. Itu hanya boleh untuk role sistem ini: Owner harus
    // selalu mengikuti registry, termasuk permission yang baru ditambahkan di instruksi lanjutan.
    const permissions = await repos.permissions.findByCodes(ALL_PERMISSION_CODES);
    const owner = await uow.run(async (tx) => {
      const existing = await tx.roles.findByName(OWNER_ROLE_NAME);
      const role =
        existing ??
        (await tx.roles.create(
          { name: OWNER_ROLE_NAME, description: "Akses penuh", isSystem: true },
          SYSTEM_ACTOR,
        ));
      await tx.roles.replacePermissions(
        role.id,
        permissions.map((p) => p.id),
        SYSTEM_ACTOR,
      );
      return role;
    });
    log(`role ${OWNER_ROLE_NAME}: ${permissions.length} permission`);

    // 3. Super Admin. Kalau emailnya sudah ada, JANGAN ubah (termasuk passwordnya).
    if (await repos.administrators.findByEmail(SUPER_ADMIN.email)) {
      log(`administrator ${SUPER_ADMIN.email} sudah ada, dilewati`);
    } else {
      await runAction(
        container.logger,
        container.useCases.access.createAdministrator,
        { ...SUPER_ADMIN, roleId: owner.id },
        ctx,
      );
      log(`administrator ${SUPER_ADMIN.email} dibuat`);
    }

    // 4. --sample: data contoh katalog dikerjakan di instruksi 05.
    if (options.sample) log("data contoh katalog: belum ada (instruksi 05)");
  } finally {
    await container.shutdown();
    await pool.end();
  }
}

if (import.meta.main) {
  try {
    await seed({ sample: process.argv.includes("--sample") });
  } catch (error) {
    console.error("seed gagal:", error);
    process.exit(1);
  }
}
