# 03 — Backend: Fondasi (Config, DB, Audit, Envelope, Logger, Use Case Runner)

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau kondisi kode tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- **02 harus sudah selesai**: `apps/backend` ter-scaffold dan `packages/shared` tersedia.
- Instruksi ini membangun **kerangka** yang dipakai semua modul di 04–06. Pola di sini adalah
  **template**: modul berikutnya wajib meniru bentuknya, bukan membuat versi sendiri.
- Perbedaan dengan backend lama (`../khena-backend`), sesuai [00](00-aturan-global.md):

| Backend lama | Monorepo |
|---|---|
| `route → controller → service → repository` | `presentation → application (use case) → domain`, `infrastructure` mengimplementasikan port |
| Actor di `AsyncLocalStorage`, berisi email | Actor diteruskan eksplisit lewat `ActionContext`, berformat `<tipe>:<id>` |
| `NotFoundError`/`ConflictError` → HTTP 400 | → 404 / 409 |
| Log hanya per request, level production `warn` | Log `request` + `action` + `client`, level `info`, ke file harian |
| `db` global di `utils/db.ts` | `db` dibuat di container, repository menerima executor lewat constructor |

## 0. Ringkasan

Struktur yang dibuat di instruksi ini:

```
apps/backend/
├── drizzle.config.ts
├── .env.example  .env.test
├── scripts/reset-test-db.ts
├── src/
│   ├── main.ts                                   entry: config → container → app.listen
│   ├── container.ts                              composition root
│   ├── domain/shared/
│   │   ├── actor.ts                              Actor + actorToString
│   │   ├── errors.ts                             DomainError & turunannya
│   │   └── pagination.ts                         PageQuery, Paginated<T>
│   ├── application/
│   │   ├── shared/{use-case.ts, action-context.ts}
│   │   ├── ports/{logger.port.ts, clock.port.ts, id-generator.port.ts,
│   │   │          unit-of-work.port.ts, health.port.ts}
│   │   ├── system/check-health.use-case.ts
│   │   └── logging/record-client-logs.use-case.ts
│   ├── infrastructure/
│   │   ├── config/env.ts                         loadConfig()
│   │   ├── db/{client.ts, executor.ts, audit.ts, query-helpers.ts,
│   │   │       drizzle-unit-of-work.ts, drizzle-health.ts}
│   │   ├── db/schema/{audit-columns.ts, index.ts}
│   │   ├── db/repositories/index.ts              createRepositories(executor)
│   │   ├── logging/pino-logger.ts
│   │   └── system/{system-clock.ts, uuid-v7-id-generator.ts}
│   └── presentation/http/
│       ├── app.ts                                createApp(container)
│       ├── request-state.ts                      requestId, waktu mulai, actor per request
│       ├── run-action.ts                         jalankan use case + log action
│       ├── error-status.ts                       ErrorCode → HTTP status
│       ├── rate-limiter.ts
│       ├── schemas/common.ts                     envelope & pagination untuk skema Elysia
│       ├── plugins/{request-context.plugin.ts, error-handler.plugin.ts, request-logger.plugin.ts}
│       └── modules/
│           ├── system/health.controller.ts       GET /api/health
│           └── logging/client-log.controller.ts  POST /api/logs
└── tests/
    ├── fakes/{fake-clock.ts, sequential-id-generator.ts, in-memory-logger.ts, fake-unit-of-work.ts}
    └── helpers/test-container.ts
```

---

## 1. Tahap 1 — Config & ENV

### 1.1 `src/infrastructure/config/env.ts`

```ts
/**
 * Satu-satunya tempat membaca process.env di backend (00 §9). Dipanggil SEKALI
 * di main.ts, hasilnya diteruskan lewat container. Server menolak start kalau
 * ENV wajib tidak ada, supaya salah konfigurasi ketahuan saat deploy, bukan
 * saat request pertama.
 */
export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  port: number;
  databaseUrl: string;
  log: { level: "silent" | "debug" | "info"; dir: string };
  /** Origin webclient (CORS + trustedOrigins better-auth user). */
  appPublicUrl: string;
  /** Origin webadmin (CORS + trustedOrigins better-auth admin). */
  adminAppUrl: string;
  /** true kalau backend di belakang reverse proxy (IP diambil dari X-Forwarded-For). */
  trustProxy: boolean;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env: ${name}`);
  return value;
}

function oneOf<T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  const value = process.env[name] ?? fallback;
  if (!(allowed as readonly string[]).includes(value)) {
    throw new Error(`Invalid env ${name}: ${value} (allowed: ${allowed.join(", ")})`);
  }
  return value as T;
}

export function loadConfig(): AppConfig {
  const nodeEnv = oneOf("NODE_ENV", ["development", "test", "production"] as const, "development");
  const logLevel = oneOf("LOG_LEVEL", ["silent", "debug", "info"] as const, "info");
  // Production minimal `info` supaya log aksi tidak hilang (00 §7.1).
  if (nodeEnv === "production" && logLevel === "silent") {
    throw new Error("LOG_LEVEL=silent is not allowed in production");
  }
  return {
    nodeEnv,
    port: Number(process.env.PORT ?? 5000),
    databaseUrl: required("DATABASE_URL"),
    log: { level: logLevel, dir: process.env.LOG_DIR ?? "./logs" },
    appPublicUrl: required("APP_PUBLIC_URL"),
    adminAppUrl: required("ADMIN_APP_URL"),
    trustProxy: process.env.TRUST_PROXY === "true",
  };
}
```

> `oneOf` memakai satu `as T` setelah pengecekan `includes`. Itu satu-satunya cast yang diizinkan di
> file ini. Jangan menambah cast lain.

### 1.2 `.env.example` (ganti isi dari tahap 02)

```
# --- Umum ---------------------------------------------------------------
NODE_ENV=development
PORT=5000
# development | test | production. Production tidak boleh `silent`.
LOG_LEVEL=info
# Folder file log harian (relatif terhadap apps/backend).
LOG_DIR=./logs
# true kalau di belakang reverse proxy (Nginx, Cloudflare).
TRUST_PROXY=false

# --- Database -----------------------------------------------------------
DATABASE_URL=postgres://khena:khena@localhost:5433/khena

# --- Origin frontend (CORS credentials: wajib eksplisit, tanpa wildcard) ---
APP_PUBLIC_URL=http://localhost:3000
ADMIN_APP_URL=http://localhost:5173
```

Salin ke `.env` (tidak di-commit).

### 1.3 `.env.test`

Isi sama dengan `.env.example`, kecuali:

```
NODE_ENV=test
LOG_LEVEL=silent
DATABASE_URL=postgres://khena:khena@localhost:5433/khena_test
# Port KHUSUS e2e, supaya e2e tidak pernah menembak backend dev (yang memakai DB dev).
PORT=5100
APP_PUBLIC_URL=http://localhost:3100
ADMIN_APP_URL=http://localhost:5174
```

| Port | Dev | E2E |
|---|---|---|
| backend | 5000 | **5100** |
| webadmin | 5173 | **5174** |
| webclient | 3000 | **3100** |

`.env.test` harus **lengkap** (semua variabel), karena `bun --env-file=.env.test` **menggantikan** `.env`,
bukan menggabungkannya (sudah diverifikasi). Tambahkan juga pengaman di `loadConfig()`: kalau
`nodeEnv === "test"` dan `databaseUrl` tidak mengandung `/khena_test`, lempar error
`"NODE_ENV=test must use the khena_test database"`.

File ini **di-commit** karena hanya berisi nilai dummy lokal (`.gitignore` root sudah mengecualikannya,
lihat [00 §10](00-aturan-global.md#10-git)). **Jangan pernah** menaruh kredensial asli di `.env.test`.
Instruksi 04–06 akan menambah variabel ke ketiga file ini (`.env.example`, `.env`, `.env.test`).

**Selesai jika:** `bun run --cwd apps/backend typecheck` bersih. Commit bersama tahap 2.

---

## 2. Tahap 2 — Domain & application shared

### 2.1 `src/domain/shared/actor.ts`

```ts
/** Siapa yang melakukan aksi. Format string: 00 §6. */
export type Actor =
  | { kind: "admin"; id: string }
  | { kind: "user"; id: string }
  | { kind: "guest"; email: string }
  | { kind: "system" }
  | { kind: "webhook"; provider: "midtrans" }
  | { kind: "anonymous" };

export const SYSTEM_ACTOR: Actor = { kind: "system" };
export const ANONYMOUS_ACTOR: Actor = { kind: "anonymous" };

export function actorToString(actor: Actor): string {
  switch (actor.kind) {
    case "admin":
      return `admin:${actor.id}`;
    case "user":
      return `user:${actor.id}`;
    case "guest":
      return `guest:${actor.email.toLowerCase()}`;
    case "system":
      return "system";
    case "webhook":
      return actor.provider;
    case "anonymous":
      return "anonymous";
  }
}

/**
 * String untuk kolom audit (created_by, updated_by, deleted_by). Actor
 * anonymous tidak boleh menulis ke DB: kalau sampai sini, ada controller yang
 * lupa memasang guard sesi. Ini pengaman terakhir, bukan validasi input.
 */
export function actorToAuditString(actor: Actor): string {
  if (actor.kind === "anonymous") {
    throw new Error("anonymous actor cannot write data");
  }
  return actorToString(actor);
}
```

### 2.2 `src/domain/shared/errors.ts`

```ts
import type { ErrorCode } from "@khena/shared";

/**
 * Error yang boleh dilempar domain & application. TIDAK berisi status HTTP:
 * penerjemahan code → status ada di presentation/http/error-status.ts.
 * `message` bahasa Inggris huruf kecil dan aman ditampilkan ke client.
 */
export abstract class DomainError extends Error {
  abstract readonly code: ErrorCode;

  constructor(
    message: string,
    readonly details: unknown = null,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends DomainError {
  readonly code = "NOT_FOUND";
}
export class ConflictError extends DomainError {
  readonly code = "CONFLICT";
}
/** Input valid secara bentuk, tapi melanggar aturan bisnis. */
export class BusinessRuleError extends DomainError {
  readonly code = "BAD_REQUEST";
}
export class UnauthorizedError extends DomainError {
  readonly code = "UNAUTHORIZED";
  constructor(message = "unauthorized") {
    super(message);
  }
}
export class ForbiddenError extends DomainError {
  readonly code = "FORBIDDEN";
  constructor(message = "forbidden") {
    super(message);
  }
}
export class PayloadTooLargeError extends DomainError {
  readonly code = "PAYLOAD_TOO_LARGE";
}
export class UnsupportedMediaTypeError extends DomainError {
  readonly code = "UNSUPPORTED_MEDIA_TYPE";
}
export class RateLimitedError extends DomainError {
  readonly code = "RATE_LIMITED";
  constructor(message = "too many requests") {
    super(message);
  }
}
/** Provider ongkir (Biteship) gagal / tidak memberi tarif. */
export class ShippingProviderError extends DomainError {
  readonly code = "SHIPPING_ERROR";
  constructor(message = "failed to calculate shipping cost") {
    super(message);
  }
}
/** Payment gateway (Midtrans) gagal. */
export class PaymentProviderError extends DomainError {
  readonly code = "PAYMENT_ERROR";
  constructor(message = "failed to create payment") {
    super(message);
  }
}
```

> Kalau TypeScript mengeluh `readonly code = "NOT_FOUND"` melebar menjadi `string`, tulis
> `readonly code = "NOT_FOUND" as const`. Jangan mengubah `abstract readonly code: ErrorCode`.

### 2.3 `src/domain/shared/pagination.ts`

```ts
export interface PageQuery {
  page: number; // mulai dari 1
  limit: number; // 1..100
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export function offsetOf(query: PageQuery): number {
  return (query.page - 1) * query.limit;
}
```

### 2.4 `src/application/shared/`

`action-context.ts`:

```ts
import type { Actor } from "../../domain/shared/actor";

/** Konteks setiap eksekusi use case. Dibuat presentation dari request. */
export interface ActionContext {
  actor: Actor;
  /** Sama dengan header X-Request-Id; mengikat log request, action, dan client. */
  requestId: string;
}
```

`use-case.ts`:

```ts
import type { ActionContext } from "./action-context";

/**
 * Bentuk SEMUA use case backend. `name` dipakai untuk log action, format
 * `<modul>.<entitas>.<aksi>` (mis. "catalog.product.create").
 */
export interface UseCase<I, O> {
  readonly name: string;
  execute(input: I, ctx: ActionContext): Promise<O>;
}
```

### 2.5 Port

`ports/logger.port.ts`:

```ts
export type LogFields = Record<string, unknown>;

/** Logger aplikasi. Implementasi: pino (infrastructure/logging/pino-logger.ts). */
export interface AppLogger {
  debug(fields: LogFields, message: string): void;
  info(fields: LogFields, message: string): void;
  warn(fields: LogFields, message: string): void;
  error(fields: LogFields, message: string): void;
}
```

`ports/clock.port.ts`: `export interface Clock { now(): Date }`

`ports/id-generator.port.ts`: `export interface IdGenerator { next(): string }` (UUID v7)

`ports/health.port.ts`: `export interface DatabaseHealth { ping(): Promise<boolean> }`

`ports/unit-of-work.port.ts`:

```ts
/**
 * Kumpulan semua repository. Bertambah di setiap instruksi:
 * 04 → access, 05 → catalog, 06 → order. Tipe tiap property adalah interface
 * repository di domain, BUKAN kelas Drizzle.
 */
// biome-ignore lint/complexity/noBannedTypes: diisi instruksi 04
export type Repositories = {};

/**
 * Menjalankan beberapa operasi repository dalam SATU transaksi database.
 * `work` menerima repository yang terikat ke transaksi itu. Kalau `work`
 * melempar error, semua perubahan di-rollback.
 *
 * Aturan: JANGAN memanggil layanan luar (HTTP Midtrans/Biteship/S3) di dalam
 * `work`. Panggil sebelum atau sesudahnya (sama dengan backend lama).
 */
export interface UnitOfWork {
  run<T>(work: (repos: Repositories) => Promise<T>): Promise<T>;
}
```

> `biome-ignore` di atas adalah **satu-satunya** yang diizinkan, dan **wajib dihapus** di instruksi 04
> saat `Repositories` mendapat property pertama.

**Selesai jika:** typecheck bersih, `bun run arch` OK (domain & application tidak mengimpor paket luar
selain `@khena/shared`). Commit: `feat(backend): config, error domain, actor, dan port dasar`.

---

## 3. Tahap 3 — Infrastructure: DB, audit, unit of work, logger, sistem

### 3.1 `src/infrastructure/db/schema/audit-columns.ts`

```ts
import { timestamp, varchar } from "drizzle-orm/pg-core";

/**
 * Kolom audit WAJIB di semua tabel domain (00 §5.2). Spread di setiap pgTable:
 *   export const products = pgTable("products", { id: ..., ...auditColumns }, ...)
 * Nilai *_by berformat actor string (00 §6), diisi helper di ../audit.ts.
 */
export const auditColumns = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  createdBy: varchar("created_by", { length: 320 }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  updatedBy: varchar("updated_by", { length: 320 }).notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedBy: varchar("deleted_by", { length: 320 }),
};
```

`schema/index.ts`: untuk sekarang `export * from "./audit-columns";`. Setiap file schema baru di
instruksi berikutnya **wajib** ditambahkan ke sini (drizzle-kit dan `client.ts` membaca dari file ini).

### 3.2 `src/infrastructure/db/client.ts` dan `executor.ts`

```ts
// client.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export function createDb(databaseUrl: string) {
  const pool = new Pool({ connectionString: databaseUrl, max: 10 });
  const db = drizzle({ client: pool, schema });
  return { db, pool };
}

export type Db = ReturnType<typeof createDb>["db"];
```

```ts
// executor.ts
import type { Db } from "./client";

/** Transaksi Drizzle. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Yang diterima constructor repository: koneksi biasa ATAU transaksi. */
export type DbExecutor = Db | Tx;
```

### 3.3 `src/infrastructure/db/audit.ts`

```ts
import { type Actor, actorToAuditString } from "../../domain/shared/actor";

/** Kolom audit untuk INSERT. updated_* ikut diisi supaya tidak pernah kosong. */
export function auditInsert(actor: Actor) {
  const by = actorToAuditString(actor);
  const now = new Date();
  return { createdAt: now, createdBy: by, updatedAt: now, updatedBy: by };
}

/** Kolom audit untuk UPDATE. */
export function auditUpdate(actor: Actor) {
  return { updatedAt: new Date(), updatedBy: actorToAuditString(actor) };
}

/** Kolom audit untuk SOFT DELETE (00 §5.3). */
export function auditDelete(actor: Actor) {
  const by = actorToAuditString(actor);
  const now = new Date();
  return { deletedAt: now, deletedBy: by, updatedAt: now, updatedBy: by };
}
```

### 3.4 `src/infrastructure/db/query-helpers.ts`

```ts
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
```

### 3.5 Repositories & unit of work

`db/repositories/index.ts`:

```ts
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
```

`db/drizzle-unit-of-work.ts`:

```ts
import type { Repositories, UnitOfWork } from "../../application/ports/unit-of-work.port";
import type { Db } from "./client";
import { createRepositories } from "./repositories";

export class DrizzleUnitOfWork implements UnitOfWork {
  constructor(private readonly db: Db) {}

  run<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(createRepositories(tx)));
  }
}
```

`db/drizzle-health.ts`: implementasi `DatabaseHealth.ping()` dengan `db.execute(sql\`select 1\`)`,
mengembalikan `false` (bukan melempar) kalau gagal.

### 3.6 `src/infrastructure/system/`

- `system-clock.ts`: `export class SystemClock implements Clock { now() { return new Date(); } }`
- `uuid-v7-id-generator.ts`: `export class UuidV7IdGenerator implements IdGenerator { next() { return Bun.randomUUIDv7(); } }`

### 3.7 `src/infrastructure/logging/pino-logger.ts`

```ts
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { multistream, pino, type StreamEntry } from "pino";
import pretty from "pino-pretty";
import pinoRoll from "pino-roll";
import type { AppLogger, LogFields } from "../../application/ports/logger.port";
import type { AppConfig } from "../config/env";

/**
 * Lapis kedua pengaman data sensitif (00 §7.3). Lapis pertama: jangan pernah
 * memasukkan data ini ke log sama sekali.
 */
const REDACT_PATHS = [
  "password",
  "*.password",
  "token",
  "*.token",
  "csrfToken",
  "*.csrfToken",
  "sessionId",
  "*.sessionId",
  "cookie",
  "*.cookie",
  "authorization",
  "*.authorization",
  "headers.cookie",
  "headers.authorization",
];

/**
 * Logger pino yang menulis ke DUA tujuan:
 * 1. File JSON harian di config.log.dir (pino-roll, simpan 30 file).
 * 2. Stdout: pino-pretty di development, JSON di production.
 * Memakai multistream (in-process), BUKAN pino.transport (worker thread),
 * supaya perilakunya sama di Bun.
 */
export async function createPinoLogger(config: AppConfig): Promise<AppLogger> {
  if (config.log.level === "silent") {
    return new PinoAppLogger(pino({ level: "silent" }));
  }

  mkdirSync(config.log.dir, { recursive: true });
  const fileStream = await pinoRoll({
    file: join(config.log.dir, "app"),
    frequency: "daily",
    dateFormat: "yyyy-MM-dd",
    extension: ".log",
    mkdir: true,
    limit: { count: 30 },
  });

  const streams: StreamEntry[] = [
    { level: config.log.level, stream: fileStream },
    {
      level: config.log.level,
      stream:
        config.nodeEnv === "development"
          ? pretty({ colorize: true, translateTime: "SYS:standard", ignore: "pid,hostname" })
          : process.stdout,
    },
  ];

  const logger = pino(
    {
      level: config.log.level,
      base: { service: "backend", env: config.nodeEnv },
      redact: { paths: REDACT_PATHS, censor: "[REDACTED]" },
      timestamp: pino.stdTimeFunctions.isoTime,
    },
    multistream(streams),
  );
  return new PinoAppLogger(logger);
}

class PinoAppLogger implements AppLogger {
  constructor(private readonly logger: pino.Logger) {}
  debug(fields: LogFields, message: string) {
    this.logger.debug(fields, message);
  }
  info(fields: LogFields, message: string) {
    this.logger.info(fields, message);
  }
  warn(fields: LogFields, message: string) {
    this.logger.warn(fields, message);
  }
  error(fields: LogFields, message: string) {
    this.logger.error(fields, message);
  }
}
```

> Nama export pino-roll / pino-pretty / tipe pino bisa sedikit berbeda antar versi. Cek
> `node_modules/pino-roll/README.md` dan `node_modules/pino/pino.d.ts`. Kalau `pinoRoll` tidak
> mengembalikan stream (Promise<SonicBoom>), **berhenti dan tanya**, jangan mengganti ke `console`.

### 3.8 `drizzle.config.ts` dan script DB

```ts
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/infrastructure/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  strict: true,
  verbose: true,
});
```

Script `db:generate`/`db:migrate` (dari 02) memakai `bun --bun drizzle-kit ...` supaya drizzle-kit jalan
di runtime Bun, yang otomatis membaca `apps/backend/.env`. Jangan menggantinya dengan `npx`/`node`.

`scripts/reset-test-db.ts`:

```ts
/**
 * Reset database TEST: drop semua tabel, jalankan semua migrasi, lalu seed.
 *   bun run --cwd apps/backend db:reset:test
 * Dipakai globalSetup Playwright (instruksi 07/08). Menolak jalan kalau
 * DATABASE_URL bukan database test lokal, supaya tidak pernah menghapus data dev/production.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

const url = process.env.DATABASE_URL ?? "";
if (!url.includes("localhost:5433/khena_test")) {
  console.error(`reset-test-db: menolak DATABASE_URL non-test: ${url.replace(/\/\/.*@/, "//***@")}`);
  process.exit(1);
}

const pool = new Pool({ connectionString: url });
await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
await migrate(drizzle({ client: pool }), { migrationsFolder: "./drizzle" });
await pool.end();
// Seed ditambahkan di instruksi 04 (scripts/seed.ts).
process.stdout.write("reset-test-db: selesai\n");
```

**Selesai jika:** typecheck bersih; `bun run arch` OK. (`db:generate` belum menghasilkan apa pun karena
belum ada tabel; itu wajar.) Commit: `feat(backend): infrastruktur db, audit, unit of work, dan logger`.

---

## 4. Tahap 4 — Presentation: app, request state, error envelope, request log

### 4.1 `src/presentation/http/request-state.ts`

```ts
import { ANONYMOUS_ACTOR, type Actor } from "../../domain/shared/actor";
import type { ActionContext } from "../../application/shared/action-context";

interface RequestState {
  requestId: string;
  startedAt: number;
  actor: Actor;
}

// WeakMap dikunci ke objek Request: terisolasi per request dan otomatis
// ter-GC saat request selesai (pola yang sama dengan logger plugin lama).
const states = new WeakMap<Request, RequestState>();
const REQUEST_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

export function initRequestState(request: Request): RequestState {
  const incoming = request.headers.get("x-request-id");
  const state: RequestState = {
    requestId: incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : crypto.randomUUID(),
    startedAt: performance.now(),
    actor: ANONYMOUS_ACTOR,
  };
  states.set(request, state);
  return state;
}

export function getRequestState(request: Request): RequestState {
  return states.get(request) ?? initRequestState(request);
}

/** Dipanggil plugin sesi (instruksi 04) setelah sesi valid. */
export function setRequestActor(request: Request, actor: Actor): void {
  getRequestState(request).actor = actor;
}

/** ActionContext untuk use case dari request ini. */
export function contextOf(request: Request): ActionContext {
  const { actor, requestId } = getRequestState(request);
  return { actor, requestId };
}
```

### 4.2 `src/presentation/http/error-status.ts`

```ts
import type { ErrorCode } from "@khena/shared";

/** Satu-satunya tempat ErrorCode diterjemahkan ke status HTTP (00 §4.2). */
export const ERROR_HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 422,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  RATE_LIMITED: 429,
  SHIPPING_ERROR: 502,
  PAYMENT_ERROR: 502,
  INTERNAL_ERROR: 500,
};

export function errorBody(code: ErrorCode, message: string, details: unknown = null) {
  return { error: { code, message, details } };
}
```

### 4.3 `src/presentation/http/schemas/common.ts`

```ts
import { PAGINATION } from "@khena/shared";
import { type TSchema, t } from "elysia";

/** { data: T } */
export const dataEnvelope = <T extends TSchema>(schema: T) => t.Object({ data: schema });

export const paginationMeta = t.Object({
  page: t.Number(),
  limit: t.Number(),
  total: t.Number(),
  totalPages: t.Number(),
});

/** { data: T[], meta } */
export const listEnvelope = <T extends TSchema>(item: T) =>
  t.Object({ data: t.Array(item), meta: paginationMeta });

export const errorEnvelope = t.Object({
  error: t.Object({ code: t.String(), message: t.String(), details: t.Unknown() }),
});

/** Spread ke opsi `response` route: { 200: dataEnvelope(x), ...errorResponses } */
export const errorResponses = {
  400: errorEnvelope,
  401: errorEnvelope,
  403: errorEnvelope,
  404: errorEnvelope,
  409: errorEnvelope,
  422: errorEnvelope,
};

/** Query pagination standar. Spread ke t.Object query endpoint list. */
export const paginationQuery = {
  page: t.Optional(t.Numeric({ minimum: 1, default: PAGINATION.defaultPage })),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: PAGINATION.maxLimit, default: PAGINATION.defaultLimit })),
};

/** Baca page/limit dengan default (00 §4.1). */
export function toPageQuery(query: { page?: number; limit?: number }) {
  return { page: query.page ?? PAGINATION.defaultPage, limit: query.limit ?? PAGINATION.defaultLimit };
}

/** Ubah Paginated<T> domain + mapper menjadi body list envelope. */
export function toListBody<T, R>(
  result: { items: T[]; total: number; page: number; limit: number },
  map: (item: T) => R,
) {
  return {
    data: result.items.map(map),
    meta: {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: result.total === 0 ? 0 : Math.ceil(result.total / result.limit),
    },
  };
}
```

### 4.4 Plugin

Semua plugin adalah **fungsi pabrik** yang menerima dependency (tanpa singleton global) dan
mendaftarkan hook dengan scope **global** supaya berlaku untuk semua route yang di-`use` sesudahnya.

**`plugins/request-context.plugin.ts`** — `onRequest`: `initRequestState(request)`.
`onAfterHandle`/`onError`: set header response `X-Request-Id`.

**`plugins/error-handler.plugin.ts`** — `onError`, urutan pemeriksaan:

| Kondisi | Status | Body |
|---|---|---|
| `error instanceof DomainError` | `ERROR_HTTP_STATUS[error.code]` | `errorBody(error.code, error.message, error.details)` |
| `code === "VALIDATION"` | 422 | `errorBody("VALIDATION_ERROR", "validation failed", issues)` dengan `issues: ValidationIssue[]` dari `error.all` (ambil `path` dan `message` saja, **jangan** sertakan `value` karena bisa berisi password) |
| `code === "PARSE"` | 400 | `errorBody("BAD_REQUEST", "invalid request body")` |
| `code === "NOT_FOUND"` | 404 | `errorBody("NOT_FOUND", "route not found")` |
| error punya property `code === PG_UNIQUE_VIOLATION` (`"23505"`, termasuk di `error.cause`) | 409 | `errorBody("CONFLICT", "data already exists")` |
| lainnya | 500 | `errorBody("INTERNAL_ERROR", "internal server error")` + `logger.error({ type: "error", requestId, err }, "unhandled error")` |

Plugin ini menerima `AppLogger` dan **tidak** menulis log untuk 4xx (sudah dicatat request-logger dan runAction).

**`plugins/request-logger.plugin.ts`** — `onAfterResponse`: tulis satu entri `type: "request"`
(00 §7.2) dengan `requestId`, `method`, `path` (**tanpa** query string), `status`, `durationMs`
(2 desimal), `actor` (`actorToString`), `userAgent` (dipotong 200 karakter). Level: 5xx `error`,
4xx `warn`, sisanya `info`.

### 4.5 `src/presentation/http/run-action.ts`

```ts
import type { AppLogger } from "../../application/ports/logger.port";
import type { ActionContext } from "../../application/shared/action-context";
import type { UseCase } from "../../application/shared/use-case";
import { actorToString } from "../../domain/shared/actor";
import { DomainError } from "../../domain/shared/errors";

/**
 * SATU-SATUNYA cara controller menjalankan use case. Mencatat log `action`
 * (00 §7.2) untuk sukses maupun gagal, lalu meneruskan hasil/error apa adanya
 * (error diterjemahkan ke envelope oleh error-handler plugin).
 */
export async function runAction<I, O>(
  logger: AppLogger,
  useCase: UseCase<I, O>,
  input: I,
  ctx: ActionContext,
  options: { entityId?: (output: O) => string | undefined } = {},
): Promise<O> {
  const startedAt = performance.now();
  const base = { type: "action", action: useCase.name, actor: actorToString(ctx.actor), requestId: ctx.requestId };
  try {
    const output = await useCase.execute(input, ctx);
    logger.info(
      { ...base, outcome: "success", durationMs: elapsed(startedAt), entityId: options.entityId?.(output) },
      "action",
    );
    return output;
  } catch (err) {
    if (err instanceof DomainError) {
      logger.warn({ ...base, outcome: "failure", durationMs: elapsed(startedAt), errorCode: err.code }, "action");
    } else {
      logger.error(
        { ...base, outcome: "failure", durationMs: elapsed(startedAt), errorCode: "INTERNAL_ERROR", err },
        "action",
      );
    }
    throw err;
  }
}

function elapsed(startedAt: number): number {
  return Math.round((performance.now() - startedAt) * 100) / 100;
}
```

### 4.6 `src/presentation/http/app.ts`

```ts
import { cors } from "@elysia/cors";
import { Elysia } from "elysia";
import type { Container } from "../../container";
import { healthController } from "./modules/system/health.controller";
import { clientLogController } from "./modules/logging/client-log.controller";
import { errorHandlerPlugin } from "./plugins/error-handler.plugin";
import { requestContextPlugin } from "./plugins/request-context.plugin";
import { requestLoggerPlugin } from "./plugins/request-logger.plugin";

/**
 * Merakit aplikasi HTTP dari container. Dipakai main.ts (server sungguhan)
 * dan test (container berisi fake). Urutan .use() penting: plugin global dulu,
 * baru controller.
 */
export function createApp(container: Container) {
  const { config, logger } = container;
  return new Elysia({ prefix: "/api" })
    .use(
      cors({
        // Cookie sesi → credentials wajib true → origin wajib eksplisit.
        origin: [config.appPublicUrl, config.adminAppUrl],
        credentials: true,
        methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "X-CSRF-Token", "X-Request-Id"],
        exposeHeaders: ["X-Request-Id"],
      }),
    )
    .use(requestContextPlugin())
    .use(requestLoggerPlugin(logger))
    .use(errorHandlerPlugin(logger))
    .use(healthController(container))
    .use(clientLogController(container));
}

export type App = ReturnType<typeof createApp>;
```

Method `PUT` sengaja tidak dipakai: semua update memakai `PATCH`.

**Selesai jika:** typecheck bersih, `bun run arch` OK. Commit: `feat(backend): app http, envelope error, request log, dan run action`.

---

## 5. Tahap 5 — Use case & endpoint pertama: health dan client log

Dua endpoint ini adalah **contoh lengkap pertama** pola use case → controller.

### 5.1 `GET /api/health`

`application/system/check-health.use-case.ts`:

```ts
export class CheckHealthUseCase implements UseCase<void, { status: "ok" | "degraded"; database: boolean }> {
  readonly name = "system.health.check";
  constructor(private readonly deps: { database: DatabaseHealth }) {}

  async execute() {
    const database = await this.deps.database.ping();
    return { status: database ? ("ok" as const) : ("degraded" as const), database };
  }
}
```

`presentation/http/modules/system/health.controller.ts`:

```ts
export const healthController = (c: Container) =>
  new Elysia({ name: "health-controller" }).get(
    "/health",
    async ({ request, set }) => {
      const result = await runAction(c.logger, c.useCases.system.checkHealth, undefined, contextOf(request));
      if (result.status !== "ok") set.status = 503;
      return { data: result };
    },
    {
      response: {
        200: dataEnvelope(t.Object({ status: t.Literal("ok"), database: t.Boolean() })),
        503: dataEnvelope(t.Object({ status: t.Literal("degraded"), database: t.Boolean() })),
      },
    },
  );
```

### 5.2 `POST /api/logs`

Kontrak di `@khena/shared/logging.ts`. Use case `application/logging/record-client-logs.use-case.ts`:

| Langkah | Aturan |
|---|---|
| 1 | Input: `{ batch: ClientLogBatch; userAgent: string | null }` |
| 2 | Buang entri yang `event`-nya tidak cocok `LOG_EVENT_PATTERN` (hitung sebagai `rejected`) |
| 3 | `path`: buang query string dan hash (`/a?b=1#c` → `/a`), potong ke `maxPathLength` |
| 4 | `context`: ambil maksimal `maxContextKeys` key, string dipotong ke `maxStringLength`, nilai non-primitif dibuang. Key yang namanya mengandung `password`, `token`, `secret`, `cookie`, `phone`, `address` (case-insensitive) **dibuang** |
| 5 | Untuk setiap entri valid: `logger[entry.level]({ type: "client", source, event, path, clientTime: entry.timestamp, actor: actorToString(ctx.actor), requestId: ctx.requestId, userAgent, context }, "client")` |
| 6 | Output: `{ accepted: number; rejected: number }` |

Nama use case: `logging.client_log.record`. **Pengecualian dari aturan runAction**: controller memanggil
`useCase.execute()` langsung (tanpa `runAction`), karena endpoint ini menulis log itu sendiri. Mencatat
action untuk setiap batch log hanya akan menggandakan volume. Request log tetap tercatat.

Controller `presentation/http/modules/logging/client-log.controller.ts`:

- `POST /logs`, `parse: "json"` (tolak `text/plain` dan form, supaya tidak bisa dikirim lewat form lintas situs).
- Body: `t.Object({ source: t.Union(LOG_SOURCES.map(s => t.Literal(s))), entries: t.Array(entry, { minItems: 1, maxItems: CLIENT_LOG_LIMITS.maxEntriesPerBatch }) })`,
  `entry` = `{ level: t.Union(literals), event: t.String({ maxLength: 100 }), path: t.String({ maxLength: 2000 }), timestamp: t.String({ maxLength: 40 }), context: t.Optional(t.Record(t.String(), t.Union([t.String(), t.Number(), t.Boolean(), t.Null()]))) }`.
- Rate limit per IP (`rate-limiter.ts`, 5.3). Lewat batas → lempar `RateLimitedError` (→ 429).
- Response `202`: `dataEnvelope(t.Object({ accepted: t.Number(), rejected: t.Number() }))`.
- **Tidak** butuh sesi dan **tidak** butuh CSRF (pengecualian tercatat). Actor sementara selalu
  `anonymous`. Instruksi 04 menambahkan resolusi actor dari cookie sesi sesuai `source`.

### 5.3 `src/presentation/http/rate-limiter.ts`

Fixed window in-memory:

```ts
/** Rate limiter fixed-window di memori (cukup untuk satu instance server). */
export class FixedWindowRateLimiter {
  private readonly hits = new Map<string, { windowStart: number; count: number }>();

  constructor(private readonly options: { limit: number; windowMs: number; now?: () => number }) {}

  /** true kalau request boleh lanjut. */
  consume(key: string): boolean {
    const now = this.options.now?.() ?? Date.now();
    const current = this.hits.get(key);
    if (!current || now - current.windowStart >= this.options.windowMs) {
      this.hits.set(key, { windowStart: now, count: 1 });
      this.prune(now);
      return true;
    }
    current.count += 1;
    return current.count <= this.options.limit;
  }

  // Cegah Map tumbuh tanpa batas: buang window yang sudah lewat.
  private prune(now: number) {
    if (this.hits.size < 10_000) return;
    for (const [key, value] of this.hits) {
      if (now - value.windowStart >= this.options.windowMs) this.hits.delete(key);
    }
  }
}
```

IP klien: kalau `config.trustProxy`, ambil IP pertama dari `X-Forwarded-For`; selain itu
`server?.requestIP(request)?.address`. Kalau tidak diketahui, pakai `"unknown"`.

### 5.4 `src/container.ts` dan `src/main.ts`

```ts
// container.ts
import { CheckHealthUseCase } from "./application/system/check-health.use-case";
import { RecordClientLogsUseCase } from "./application/logging/record-client-logs.use-case";
import type { AppLogger } from "./application/ports/logger.port";
import type { AppConfig } from "./infrastructure/config/env";
import { createDb } from "./infrastructure/db/client";
import { DrizzleHealth } from "./infrastructure/db/drizzle-health";
import { createPinoLogger } from "./infrastructure/logging/pino-logger";

export type { AppConfig } from "./infrastructure/config/env";

/**
 * COMPOSITION ROOT (00 §3). Satu-satunya tempat adapter infrastructure dibuat
 * dan dirangkai ke use case. Presentation hanya melihat tipe Container.
 */
export interface Container {
  config: AppConfig;
  logger: AppLogger;
  useCases: {
    system: { checkHealth: CheckHealthUseCase };
    logging: { recordClientLogs: RecordClientLogsUseCase };
  };
  /** Dipanggil main.ts sebelum listen (instruksi 04: sinkron permission). */
  startup(): Promise<void>;
  /** Tutup koneksi DB saat shutdown. */
  shutdown(): Promise<void>;
}

export async function createContainer(config: AppConfig): Promise<Container> {
  const logger = await createPinoLogger(config);
  const { db, pool } = createDb(config.databaseUrl);

  return {
    config,
    logger,
    useCases: {
      system: { checkHealth: new CheckHealthUseCase({ database: new DrizzleHealth(db) }) },
      logging: { recordClientLogs: new RecordClientLogsUseCase({ logger }) },
    },
    async startup() {},
    async shutdown() {
      await pool.end();
    },
  };
}
```

```ts
// main.ts
import { createContainer } from "./container";
import { loadConfig } from "./infrastructure/config/env";
import { createApp } from "./presentation/http/app";

const config = loadConfig();
const container = await createContainer(config);
await container.startup();

const app = createApp(container).listen(config.port);
container.logger.info({ type: "system", port: config.port, env: config.nodeEnv }, "server started");

// Tutup rapi: hentikan terima request, lalu tutup pool DB.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    container.logger.info({ type: "system", signal }, "server stopping");
    await app.stop();
    await container.shutdown();
    process.exit(0);
  });
}
```

### 5.5 Fake dan test container

`tests/fakes/`:

| File | Isi |
|---|---|
| `fake-clock.ts` | `FakeClock` dengan `now()` tetap dan `advance(ms)` |
| `sequential-id-generator.ts` | `next()` → `"id-1"`, `"id-2"`, … |
| `in-memory-logger.ts` | `InMemoryLogger implements AppLogger`, menyimpan `{ level, fields, message }[]`, helper `entries(type)` |
| `fake-unit-of-work.ts` | `FakeUnitOfWork implements UnitOfWork`: `run(work) { return work(this.repos) }`. Tidak ada rollback; test rollback dilakukan di integration test |

`tests/helpers/test-container.ts`: `createTestContainer(overrides?)` yang mengembalikan `Container`
lengkap berisi fake (config dummy, `InMemoryLogger`, use case dengan fake). Setiap instruksi yang
menambah use case **wajib** menambahkannya di sini juga.

### 5.6 Unit test yang wajib ada

| File | Kasus |
|---|---|
| `domain/shared/actor.test.ts` | Format string tiap `kind`; email guest di-lowercase; `actorToAuditString(anonymous)` melempar |
| `application/system/check-health.use-case.test.ts` | ping true → `ok`; ping false → `degraded` |
| `application/logging/record-client-logs.use-case.test.ts` | event tidak valid ditolak; query string dibuang dari path; key sensitif di context dibuang; string dipotong; level log mengikuti entri; actor & requestId tercatat |
| `presentation/http/run-action.test.ts` | sukses → log `info` `outcome: success`; `DomainError` → log `warn` + error diteruskan; error lain → log `error` `INTERNAL_ERROR` |
| `presentation/http/rate-limiter.test.ts` | lewat limit → false; window baru → reset |
| `presentation/http/app.test.ts` (memakai `createApp(createTestContainer())` + `app.handle(new Request("http://localhost/api/..."))`) | `GET /api/health` → 200 envelope; route tidak ada → 404 `NOT_FOUND` envelope; `POST /api/logs` body salah → 422 `VALIDATION_ERROR` dengan `details` array tanpa `value`; `POST /api/logs` valid → 202; response punya header `X-Request-Id`; `X-Request-Id` dari request dipakai ulang; `POST /api/logs` dengan `Content-Type: text/plain` → ditolak (4xx) |

Hapus flag `--pass-with-no-tests` dari script `test` backend (lihat 02 tahap 6).

**Selesai jika:**

- `bun run verify` hijau.
- `bun run --cwd apps/backend dev`, lalu:
  - `curl -i http://localhost:5000/api/health` → `200 {"data":{"status":"ok","database":true}}` dan header `X-Request-Id`.
  - `curl -i http://localhost:5000/api/nope` → `404` envelope `NOT_FOUND`.
  - `curl -i -X POST http://localhost:5000/api/logs -H "Content-Type: application/json" -d '{"source":"webclient","entries":[{"level":"info","event":"page.view","path":"/?a=1","timestamp":"2026-01-01T00:00:00Z","context":{"route":"/","password":"x"}}]}'` → `202`.
  - File `apps/backend/logs/app.<tanggal>.1.log` berisi entri `type: "request"` dan `type: "client"`,
    `path` entri client `/` (tanpa query), dan **tidak** ada key `password`.
- Matikan Postgres (`docker compose stop postgres`), `GET /api/health` → `503` `degraded`. Nyalakan lagi.

Commit: `feat(backend): endpoint health dan log client`. Perbarui status 03 di `docs/instruksi/README.md`.

---

## 6. Pola Modul (WAJIB ditiru instruksi 04–06)

Setiap fitur baru di backend dikerjakan dengan urutan yang sama:

1. **Shared DTO**: tipe response di `packages/shared/src/dto/<modul>.ts`, ekspor dari `dto/index.ts`.
2. **Domain**: entitas/aturan murni + interface repository di `src/domain/<modul>/`. Unit test fungsi aturan.
3. **Schema DB**: `src/infrastructure/db/schema/<modul>.ts` dengan `...auditColumns`, partial unique,
   index FK. Ekspor dari `schema/index.ts`. `db:generate` → periksa SQL → `db:migrate`.
4. **Repository Drizzle**: `src/infrastructure/db/repositories/drizzle-<entitas>.repository.ts`,
   constructor `(private readonly db: DbExecutor)`. Semua baca memakai `notDeleted()`. Semua tulis
   menerima `actor` dan memakai `auditInsert/Update/Delete`. Tambahkan ke `Repositories` (port) dan
   `createRepositories()`.
5. **Use case**: satu file per aksi di `src/application/<modul>/`. Dependency lewat constructor `deps`.
   Unit test dengan fake in-memory (`tests/fakes/in-memory-<entitas>.repository.ts`).
6. **Controller**: `src/presentation/http/modules/<modul>/<scope>-<entitas>.controller.ts`. Skema
   `body`/`query`/`params`/`response` lengkap dengan `dataEnvelope`/`listEnvelope` + `errorResponses`.
   Mapper domain → DTO di `src/presentation/http/modules/<modul>/<entitas>.mapper.ts`. Semua use case
   dipanggil lewat `runAction`.
7. **Container**: rangkai use case di `container.ts` dan `tests/helpers/test-container.ts`. Daftarkan
   controller di `app.ts`.
8. **Verifikasi**: `bun run verify` + uji manual dengan `curl` sesuai checklist instruksi.

Aturan urutan route Elysia: path statis (`/stats`, `/bulk`) didaftarkan **sebelum** `/:id`.

---

## 7. Di Luar Scope (JANGAN dikerjakan)

- Auth, sesi, CSRF, RBAC (instruksi 04).
- Tabel domain apa pun (instruksi 04–06).
- OpenAPI/Swagger (backend lama sudah menghapusnya; tidak dipakai).
- Menyimpan log ke database atau layanan eksternal (keputusan owner K6).
