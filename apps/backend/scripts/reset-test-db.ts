/**
 * Reset database TEST: drop semua tabel, jalankan semua migrasi, lalu seed.
 *   bun run --cwd apps/backend db:reset:test
 * Dipakai globalSetup Playwright (instruksi 07/08). Menolak jalan kalau
 * DATABASE_URL bukan database test lokal, supaya tidak pernah menghapus data dev/production.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { seed } from "./seed";

const url = process.env.DATABASE_URL ?? "";
if (!url.includes("localhost:5433/khena_test")) {
  console.error(
    `reset-test-db: menolak DATABASE_URL non-test: ${url.replace(/\/\/.*@/, "//***@")}`,
  );
  process.exit(1);
}

const pool = new Pool({ connectionString: url });
await pool.query(
  "drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;",
);
await migrate(drizzle({ client: pool }), { migrationsFolder: "./drizzle" });
await pool.end();
await seed({ sample: true });
process.stdout.write("reset-test-db: selesai\n");
