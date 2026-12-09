# 02 — Fondasi Monorepo

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu **commit** (lihat [00 §10](00-aturan-global.md#10-git)).
> Kalau kondisi repo tidak sesuai dengan dokumen ini, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Ini instruksi **pertama** di monorepo. Penomoran melanjutkan instruksi lama 01
  (lihat [README](README.md#hubungan-dengan-instruksi-lama)).
- Semua aturan di [00-aturan-global.md](00-aturan-global.md) berlaku.

## 0. Ringkasan

Kondisi awal (sudah dibuat owner, **jangan diubah** kecuali diminta di bawah):

| File | Isi |
|---|---|
| `package.json` | Workspaces `apps/*` + `packages/*`, script turbo, devDependency `turbo`, `@biomejs/biome`, `typescript@~6.0` |
| `turbo.json` | Task `build`, `typecheck`, `test`, `test:e2e`, `dev` |
| `tsconfig.base.json` | Opsi TS strict bersama |
| `biome.json` | Lint + format semua app |
| `docker-compose.yml` + `docker/postgres/init.sql` | Postgres `:5433` (DB `khena` + `khena_test`), MinIO `:9010`/`:9011` + bucket |
| `scripts/check-architecture.ts` | `bun run arch` |
| `.gitignore`, `.editorconfig`, `.gitattributes` | - |

Hasil akhir instruksi ini:

- `packages/shared` berisi tipe dan konstanta bersama.
- `apps/backend`, `apps/webadmin`, `apps/webclient` ter-scaffold dengan folder clean architecture
  **kosong** (diisi instruksi 03–08), lengkap dengan script `dev`, `build`, `typecheck`, `test`/`test:e2e`.
- `bun run dev` menjalankan ketiga app. `bun run verify` hijau.

> TypeScript dikunci di `~6.0`. **Jangan** upgrade ke TypeScript 7 (native port): Next.js dan
> beberapa tool belum kompatibel.

---

## 1. Tahap 1 — Siapkan layanan lokal

1. `bun install` di root.
2. `bun run db:up`. Tunggu sampai `docker compose ps` menunjukkan `postgres` dan `minio` **healthy**
   dan `minio-init` selesai (`exited (0)`).
3. Periksa:
   ```bash
   docker compose exec postgres psql -U khena -d khena -c "select 1"
   docker compose exec postgres psql -U khena -d khena_test -c "select 1"
   ```
4. Buka `http://localhost:9011` (minioadmin/minioadmin). Pastikan bucket `khena-media` dan
   `khena-media-test` ada.

> Kalau `khena_test` tidak ada, berarti volume Postgres sudah dibuat sebelum `init.sql` dipasang.
> Jalankan `docker compose down -v` lalu `bun run db:up` lagi (data dev hilang, dan di tahap ini memang belum ada).

**Selesai jika:** kedua perintah `psql` mengembalikan `1` dan kedua bucket ada. Tidak ada commit di tahap ini.

---

## 2. Tahap 2 — `packages/shared`

Paket TypeScript murni (tanpa dependency runtime, tanpa build step). Diimpor sebagai source oleh ketiga app.

### 2.1 `packages/shared/package.json`

```json
{
  "name": "@khena/shared",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts"
  },
  "scripts": {
    "typecheck": "tsc --noEmit",
    "test": "bun test"
  },
  "devDependencies": {
    "@types/bun": "latest"
  }
}
```

### 2.2 `packages/shared/tsconfig.json`

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "types": ["bun"]
  },
  "include": ["src"]
}
```

### 2.3 `packages/shared/src/envelope.ts`

```ts
/**
 * Bentuk envelope SEMUA response backend (lihat docs/instruksi/00 §4).
 * Dipakai backend (skema response) dan kedua frontend (parsing response).
 */

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Sukses, satu objek. */
export interface DataEnvelope<T> {
  data: T;
}

/** Sukses, array. Selalu dengan meta, termasuk list kecil. */
export interface ListEnvelope<T> {
  data: T[];
  meta: PaginationMeta;
}

export const ERROR_CODES = [
  "VALIDATION_ERROR",
  "BAD_REQUEST",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "PAYLOAD_TOO_LARGE",
  "UNSUPPORTED_MEDIA_TYPE",
  "RATE_LIMITED",
  "SHIPPING_ERROR",
  "PAYMENT_ERROR",
  "INTERNAL_ERROR",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Isi `details` untuk VALIDATION_ERROR. */
export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ErrorBody {
  code: ErrorCode;
  message: string;
  details: unknown;
}

export interface ErrorEnvelope {
  error: ErrorBody;
}

export const PAGINATION = {
  defaultPage: 1,
  defaultLimit: 20,
  maxLimit: 100,
} as const;

/** Hitung meta pagination. totalPages 0 kalau tidak ada data. */
export function buildPaginationMeta(page: number, limit: number, total: number): PaginationMeta {
  return { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };
}

export function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  if (typeof value !== "object" || value === null || !("error" in value)) return false;
  const error = (value as { error: unknown }).error;
  return (
    typeof error === "object" &&
    error !== null &&
    typeof (error as { code?: unknown }).code === "string" &&
    typeof (error as { message?: unknown }).message === "string"
  );
}
```

### 2.4 `packages/shared/src/enums.ts`

```ts
/**
 * Nilai status yang sah. Disimpan sebagai varchar di DB, dijaga di domain backend,
 * dan dipakai frontend untuk label/filter. Urutan array = urutan tampilan.
 */

export const CATEGORY_STATUSES = ["draft", "published"] as const;
export type CategoryStatus = (typeof CATEGORY_STATUSES)[number];

export const PRODUCT_STATUSES = ["draft", "published", "archived"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const VARIANT_VISIBILITIES = ["visible", "hidden"] as const;
export type VariantVisibility = (typeof VARIANT_VISIBILITIES)[number];

export const ORDER_STATUSES = ["pending", "processing", "shipped", "completed", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ["unpaid", "paid", "expired", "failed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const STOCK_MOVEMENT_REASONS = [
  "initial", // stok awal saat varian dibuat
  "adjustment", // penyesuaian manual admin
  "order", // dipotong saat checkout
  "order_cancel", // dikembalikan saat order dibatalkan / pembayaran gagal
] as const;
export type StockMovementReason = (typeof STOCK_MOVEMENT_REASONS)[number];
```

### 2.5 `packages/shared/src/permissions.ts`

```ts
/**
 * Registry permission RBAC. Sumber kebenaran tunggal:
 * - backend menyinkronkan isinya ke tabel `permissions` setiap start,
 * - backend memakai PermissionCode di macro requirePermission,
 * - webadmin memakai PermissionCode untuk menampilkan/menyembunyikan menu & tombol.
 *
 * Menambah modul = menambah key di sini (instruksi lanjutan). JANGAN menghapus
 * atau mengganti nama kode yang sudah ada tanpa izin owner.
 */
export const PERMISSION_REGISTRY = {
  category: ["create", "read", "update", "delete"],
  color: ["create", "read", "update", "delete"],
  product: ["create", "read", "update", "delete"],
  stock: ["create", "read"],
  order: ["read", "update"],
  role: ["create", "read", "update", "delete"],
  administrator: ["create", "read", "update", "delete"],
  permission: ["read"],
} as const;

type Registry = typeof PERMISSION_REGISTRY;
export type PermissionModule = keyof Registry;
export type PermissionCode = {
  [M in PermissionModule]: `${M}.${Registry[M][number]}`;
}[PermissionModule];

/** Semua kode permission, mis. ["category.create", ...]. */
export const ALL_PERMISSION_CODES: PermissionCode[] = (
  Object.entries(PERMISSION_REGISTRY) as [PermissionModule, readonly string[]][]
).flatMap(([module, actions]) => actions.map((action) => `${module}.${action}` as PermissionCode));

export function isPermissionCode(value: string): value is PermissionCode {
  return (ALL_PERMISSION_CODES as string[]).includes(value);
}
```

### 2.6 `packages/shared/src/logging.ts`

```ts
/** Kontrak log dari frontend ke backend (POST /api/logs). Lihat docs/instruksi/00 §7. */

export const LOG_SOURCES = ["webclient", "webadmin"] as const;
export type LogSource = (typeof LOG_SOURCES)[number];

export const CLIENT_LOG_LEVELS = ["info", "warn", "error"] as const;
export type ClientLogLevel = (typeof CLIENT_LOG_LEVELS)[number];

export type ClientLogContext = Record<string, string | number | boolean | null>;

export interface ClientLogEntry {
  level: ClientLogLevel;
  /** Nama event, mis. "page.view", "catalog.product.create.success". */
  event: string;
  /** Path halaman saat event terjadi, TANPA query string. */
  path: string;
  /** Waktu di browser, ISO 8601. */
  timestamp: string;
  context?: ClientLogContext;
}

export interface ClientLogBatch {
  source: LogSource;
  entries: ClientLogEntry[];
}

export const CLIENT_LOG_LIMITS = {
  maxEntriesPerBatch: 50,
  maxContextKeys: 20,
  maxStringLength: 500,
  maxPathLength: 300,
  /** Request per menit per IP. */
  rateLimitPerMinute: 120,
} as const;

export const LOG_EVENT_PATTERN = /^[a-z0-9_]+(\.[a-z0-9_]+){1,4}$/;
```

### 2.7 `packages/shared/src/dto/index.ts` dan `packages/shared/src/index.ts`

`dto/index.ts` untuk sementara kosong (diisi instruksi 04–06):

```ts
// DTO response API per modul. Diisi oleh instruksi 04 (access), 05 (catalog), 06 (order).
export {};
```

`src/index.ts`:

```ts
export * from "./dto";
export * from "./envelope";
export * from "./enums";
export * from "./logging";
export * from "./permissions";
```

### 2.8 Test

`packages/shared/src/envelope.test.ts`, minimal:

| Test | Harapan |
|---|---|
| `buildPaginationMeta(1, 20, 0)` | `totalPages: 0` |
| `buildPaginationMeta(2, 20, 41)` | `totalPages: 3` |
| `isErrorEnvelope({ error: { code: "NOT_FOUND", message: "x", details: null } })` | `true` |
| `isErrorEnvelope({ data: 1 })` | `false` |

`packages/shared/src/permissions.test.ts`: `ALL_PERMISSION_CODES` berisi `"product.create"` dan tidak
berisi duplikat. `isPermissionCode("product.fly")` → `false`.

**Selesai jika:** `bun install`, `bun run --cwd packages/shared typecheck`, `bun run --cwd packages/shared test`,
dan `bun run check` bersih. Commit: `feat(shared): paket tipe dan konstanta bersama`.

---

## 3. Tahap 3 — Scaffold `apps/backend`

Tidak memakai generator. Buat file berikut secara manual.

### 3.1 Dependency

```bash
cd apps/backend
bun init -y   # lalu ganti package.json dengan isi 3.2 (hapus index.ts, README.md, .gitignore buatan bun init)
bun add elysia @elysia/cors drizzle-orm pg better-auth @better-auth/drizzle-adapter \
  file-type pino pino-roll pino-pretty
bun add -d drizzle-kit @types/pg @types/bun
```

Ketentuan versi:

- `better-auth` dan `@better-auth/drizzle-adapter` **harus versi yang sama persis** (tanpa `^`).
- **Jangan** memasang `@elysiajs/jwt`, `jsonwebtoken`, `jose`, `zod`, `dotenv`, `express`, ORM lain, atau `@aws-sdk/*` (object storage memakai `Bun.S3Client` bawaan Bun, lihat instruksi 05).
- Paket CORS memakai `@elysia/cors` (sama dengan backend lama). Jangan memasang `@elysiajs/cors` bersamaan.

### 3.2 `apps/backend/package.json` (bagian yang wajib)

```json
{
  "name": "@khena/backend",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "bun --watch src/main.ts",
    "start": "bun src/main.ts",
    "start:e2e": "bun --env-file=.env.test src/main.ts",
    "build": "bun build src/main.ts --target bun --outdir dist",
    "typecheck": "tsc --noEmit",
    "test": "bun test --path-ignore-patterns='**/*.int.test.ts'",
    "test:integration": "bun --env-file=.env.test test int.test",
    "db:generate": "bun --bun drizzle-kit generate",
    "db:migrate": "bun --bun drizzle-kit migrate",
    "db:reset:test": "bun --env-file=.env.test scripts/reset-test-db.ts",
    "seed": "bun scripts/seed.ts"
  },
  "dependencies": { "@khena/shared": "workspace:*" }
}
```

(Dependency lain hasil `bun add` tetap ada.) `scripts/reset-test-db.ts` dan `scripts/seed.ts` dibuat di
instruksi 03 dan 04. Sampai saat itu, script `db:*` dan `seed` memang belum bisa dijalankan.

### 3.3 `apps/backend/tsconfig.json`

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "lib": ["ES2023"],
    "types": ["bun"]
  },
  "include": ["src", "tests", "scripts", "drizzle.config.ts"]
}
```

### 3.4 Folder dan file awal

```
apps/backend/
├── src/
│   ├── domain/.gitkeep
│   ├── application/.gitkeep
│   ├── infrastructure/.gitkeep
│   ├── presentation/.gitkeep
│   └── main.ts
├── tests/fakes/.gitkeep
├── scripts/.gitkeep
└── .env.example          (isi lengkap ditulis di instruksi 03; untuk sekarang hanya PORT=5000)
```

`src/main.ts` sementara (diganti total di instruksi 03):

```ts
import { Elysia } from "elysia";

// Sementara: diganti composition root di instruksi 03.
new Elysia({ prefix: "/api" })
  .get("/health", () => ({ data: { status: "ok" } }))
  .listen(Number(process.env.PORT ?? 5000));
```

**Selesai jika:** `bun run --cwd apps/backend dev` lalu `curl http://localhost:5000/api/health` →
`{"data":{"status":"ok"}}`; `bun run --cwd apps/backend typecheck` bersih; `bun run arch` OK.
Commit: `feat(backend): scaffold app backend`.

---

## 4. Tahap 4 — Scaffold `apps/webadmin`

### 4.1 Generator

Dari root:

```bash
bunx create-vite@latest apps/webadmin --template react-ts --no-interactive --no-immediate --no-devtools
```

Lalu **bersihkan** hasil generator:

1. Hapus konfigurasi linter bawaan (Oxlint/ESLint): file `.oxlintrc.json`, `eslint.config.js` (mana yang ada),
   dan dependency terkait (`oxlint`, `eslint*`, `typescript-eslint`, `globals`, `@eslint/*`).
2. Hapus `README.md`, `.gitignore` milik app (root sudah punya), `src/App.css`, `src/assets/*`, `public/vite.svg` (kalau ada).
3. Pindahkan file sumber ke struktur clean architecture (4.4).

### 4.2 Dependency

```bash
cd apps/webadmin
bun add @mantine/core @mantine/hooks @mantine/notifications @mantine/modals @mantine/dates dayjs \
  @tanstack/react-query axios react-hook-form zod @hookform/resolvers react-router zustand better-auth \
  @tabler/icons-react
bun add -d @tanstack/react-query-devtools @playwright/test postcss postcss-preset-mantine postcss-simple-vars @types/node
```

Catatan:

- `zod` + `@hookform/resolvers` dipakai untuk validasi form (pasangan RHF). `@tabler/icons-react` adalah set
  ikon yang dipakai dokumentasi Mantine. Keduanya tambahan dari daftar awal owner, dan **sudah disetujui** di instruksi ini.
- `better-auth` di sini hanya untuk **client** (`better-auth/react`), versinya **sama persis** dengan backend.
- `react-router` adalah paket tunggal (v7+), **bukan** `react-router-dom`.

### 4.3 `apps/webadmin/package.json` (script wajib)

```json
{
  "name": "@khena/webadmin",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite --port 5173 --strictPort",
    "build": "tsc -b && vite build",
    "preview": "vite preview --port 5173 --strictPort",
    "typecheck": "tsc -b --noEmit",
    "test:e2e": "playwright test"
  },
  "dependencies": { "@khena/shared": "workspace:*" }
}
```

> Kalau `tsc -b --noEmit` ditolak oleh konfigurasi project references hasil generator, ganti
> `typecheck` menjadi `tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.node.json --noEmit`.

### 4.4 Struktur

```
apps/webadmin/
├── src/
│   ├── domain/.gitkeep
│   ├── application/ports/.gitkeep
│   ├── infrastructure/config/env.ts
│   ├── presentation/
│   │   ├── app/App.tsx           (sementara: <Title>Khena Admin</Title> di dalam MantineProvider)
│   │   └── main.tsx              (entry, import "@mantine/core/styles.css")
│   └── container.ts              (sementara: export {})
├── e2e/smoke.spec.ts
├── playwright.config.ts
├── postcss.config.cjs            (sesuai panduan Mantine: postcss-preset-mantine + postcss-simple-vars)
├── index.html                    (script src → /src/presentation/main.tsx, <title>Khena Admin</title>, lang="id")
├── vite.config.ts
├── tsconfig*.json
└── .env.example
```

`tsconfig.app.json` wajib: `"extends": "../../tsconfig.base.json"`, `"lib": ["ES2023", "DOM", "DOM.Iterable"]`,
`"jsx": "react-jsx"`, `"types": ["vite/client"]`, dan alias `"paths": { "@/*": ["./src/*"] }`.
`vite.config.ts` memakai alias yang sama (`resolve.alias: { "@": path.resolve(__dirname, "src") }`).

`src/infrastructure/config/env.ts`:

```ts
// Satu-satunya tempat membaca import.meta.env (lihat 00 §9).
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing env: ${name}`);
  return value;
}

export const env = {
  /** Base URL backend TANPA /api, mis. http://localhost:5000 */
  apiBaseUrl: required("VITE_API_BASE_URL", import.meta.env.VITE_API_BASE_URL),
};
```

`.env.example`:

```
# Base URL backend, tanpa /api dan tanpa trailing slash.
VITE_API_BASE_URL=http://localhost:5000
```

### 4.5 Playwright

```bash
cd apps/webadmin && bunx playwright install chromium
```

`playwright.config.ts` (versi awal; `globalSetup` dan backend ditambahkan di instruksi 07):

```ts
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:5173",
    trace: "retain-on-failure",
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "bun run dev",
    url: "http://localhost:5173",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
```

`e2e/smoke.spec.ts`: buka `/`, harapkan heading `Khena Admin` terlihat.

**Selesai jika:** `bun run --cwd apps/webadmin typecheck`, `bun run --cwd apps/webadmin build`, dan
`bun run --cwd apps/webadmin test:e2e` hijau; `bun run arch` OK; tidak ada file konfigurasi ESLint/Oxlint
di `apps/webadmin`. Commit: `feat(webadmin): scaffold app webadmin`.

---

## 5. Tahap 5 — Scaffold `apps/webclient`

### 5.1 Generator

Dari root:

```bash
bunx create-next-app@latest apps/webclient --ts --tailwind --app --src-dir --import-alias "@/*" \
  --use-bun --biome --disable-git --skip-install --no-agent-feedback --agents-md
```

Lalu bersihkan:

1. Hapus `apps/webclient/biome.json` (root yang dipakai) dan devDependency `@biomejs/biome` di app ini.
   Hapus script `lint`/`format` yang memanggil biome.
2. Hapus `README.md` dan `.gitignore` milik app.
3. **Pertahankan** `AGENTS.md` buatan Next.js dan buat `CLAUDE.md` berisi satu baris `@AGENTS.md`.
   Next.js versi ini punya **breaking changes** dari yang mungkin kamu kenal. Sebelum menulis kode Next,
   **baca panduan di `node_modules/next/dist/docs/`** sesuai topik (routing, data fetching, config).
   Aturan ini sama dengan `khena-website/AGENTS.md` di project lama.

### 5.2 Dependency

```bash
cd apps/webclient
bun install
bun add axios better-auth zod @tanstack/react-query react-hook-form @hookform/resolvers react-icons
bun add -d @tanstack/react-query-devtools @playwright/test
```

`better-auth` versinya **sama persis** dengan backend.

### 5.3 `apps/webclient/package.json` (script wajib)

```json
{
  "name": "@khena/webclient",
  "private": true,
  "scripts": {
    "dev": "next dev --port 3000",
    "build": "next build",
    "start": "next start --port 3000",
    "typecheck": "tsc --noEmit",
    "test:e2e": "playwright test"
  },
  "dependencies": { "@khena/shared": "workspace:*" }
}
```

### 5.4 `next.config.ts`

Tambahkan `transpilePackages: ["@khena/shared"]` (paket itu berupa source TS). Gambar dari MinIO/S3
didaftarkan di `images.remotePatterns` di instruksi 08.

### 5.5 Struktur

```
apps/webclient/
├── src/
│   ├── app/                      (route Next.js = presentation; layout.tsx + page.tsx sementara)
│   ├── domain/.gitkeep
│   ├── application/ports/.gitkeep
│   ├── infrastructure/config/env.ts
│   ├── presentation/.gitkeep
│   └── container.ts              (sementara: export {})
├── e2e/smoke.spec.ts
├── playwright.config.ts          (sama dengan webadmin, baseURL/port 3000, command "bun run dev")
├── tsconfig.json                 (extends ../../tsconfig.base.json, pertahankan plugin "next" dan paths "@/*")
└── .env.example
```

`src/app/page.tsx` sementara: `<h1>Khena</h1>`. `layout.tsx`: `<html lang="id">`.

`src/infrastructure/config/env.ts`:

```ts
// Satu-satunya tempat membaca process.env (lihat 00 §9).
// Variabel NEXT_PUBLIC_* harus ditulis literal supaya di-inline oleh Next saat build.
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing env: ${name}`);
  return value;
}

export const env = {
  /** Base URL backend TANPA /api, mis. http://localhost:5000 */
  apiBaseUrl: required("NEXT_PUBLIC_API_BASE_URL", process.env.NEXT_PUBLIC_API_BASE_URL),
  /** URL publik webclient, mis. http://localhost:3000 */
  appUrl: required("NEXT_PUBLIC_APP_URL", process.env.NEXT_PUBLIC_APP_URL),
};
```

`.env.example`:

```
# Base URL backend, tanpa /api dan tanpa trailing slash.
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000
# URL publik situs ini.
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Playwright: `bunx playwright install chromium` (sudah terpasang dari tahap 4, perintah ini cukup memastikan).
`e2e/smoke.spec.ts`: buka `/`, harapkan heading `Khena`.

**Selesai jika:** `typecheck`, `build`, dan `test:e2e` webclient hijau; `bun run arch` OK; tidak ada
`biome.json`/`eslint.config.*` di `apps/webclient`. Commit: `feat(webclient): scaffold app webclient`.

---

## 6. Tahap 6 — Rangkai turbo dan verifikasi menyeluruh

1. Dari root: `bun run dev`. Ketiga app jalan bersamaan: backend `:5000`, webadmin `:5173`, webclient `:3000`.
   Hentikan dengan Ctrl+C.
2. `bun run verify` → hijau. (`test` turbo menjalankan test `shared` dan backend; backend belum punya
   test sehingga `bun test` keluar dengan error "no tests found". Tambahkan flag `--pass-with-no-tests`
   ke script `test` backend **untuk sementara**, dan hapus flag itu di instruksi 03 tahap terakhir.)
3. `bun run test:e2e` → kedua smoke test hijau.
4. Buat `README.md` di root (singkat, bahasa Indonesia): prasyarat (Bun 1.3+, Docker), langkah
   `bun install` → `bun run db:up` → salin `.env.example` → `bun run dev`, daftar perintah root, dan tautan
   ke `docs/instruksi/README.md`.
5. Perbarui status instruksi 02 di `docs/instruksi/README.md`.

**Selesai jika:** ketiga langkah di atas hijau dan README root ada.
Commit: `chore(root): rangkai turbo dan readme monorepo`.

---

## 7. Di Luar Scope (JANGAN dikerjakan)

- Logika aplikasi apa pun (auth, katalog, dll.). Itu instruksi 03–08.
- CI (GitHub Actions), Dockerfile untuk deploy, konfigurasi production.
- Menambah paket di `packages/` selain `shared`.
