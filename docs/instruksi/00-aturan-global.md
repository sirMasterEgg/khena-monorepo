# 00 — Aturan Global (Berlaku untuk Semua Instruksi)

> Dokumen ini adalah **kontrak**. Setiap instruksi (02–17) mengasumsikan kamu sudah membaca dan
> mematuhi seluruh isinya. Kalau sebuah instruksi tampak bertentangan dengan dokumen ini,
> **berhenti dan tanyakan** (format di [README](README.md#cara-bertanya-ke-owner)).

Daftar isi:

1. [Peta Monorepo](#1-peta-monorepo)
2. [Perintah Verifikasi](#2-perintah-verifikasi)
3. [Clean Architecture](#3-clean-architecture)
4. [Kontrak API: Envelope](#4-kontrak-api-envelope)
5. [Database: Soft Delete & Audit](#5-database-soft-delete--audit)
6. [Actor: Siapa yang Melakukan Aksi](#6-actor-siapa-yang-melakukan-aksi)
7. [Logging: Semua Aksi Dicatat](#7-logging-semua-aksi-dicatat)
8. [Testing](#8-testing)
9. [Konvensi Kode](#9-konvensi-kode)
10. [Git](#10-git)
11. [Migrasi Database](#11-migrasi-database)
12. [Kapan Harus Berhenti](#12-kapan-harus-berhenti)
13. [Log Keputusan Owner](#13-log-keputusan-owner)

---

## 1. Peta Monorepo

```
khena-monorepo/
├── apps/
│   ├── backend/      @khena/backend    Bun + Elysia + Drizzle + better-auth      :5000
│   ├── webadmin/     @khena/webadmin   Vite + React + TS + Mantine               :5173
│   └── webclient/    @khena/webclient  Next.js + Tailwind + better-auth client   :3000
├── packages/
│   └── shared/       @khena/shared     TypeScript murni: tipe envelope, DTO, enum, permission, log
├── docs/instruksi/                     Dokumen ini
├── docker/postgres/init.sql            Membuat DB `khena_test`
├── scripts/check-architecture.ts       Pemeriksa aturan clean architecture (`bun run arch`)
├── docker-compose.yml                  Postgres :5433, MinIO :9010 (API) / :9011 (console)
├── biome.json                          Lint + format untuk SEMUA app (tidak ada ESLint/Prettier)
├── tsconfig.base.json                  Di-extend semua app/package
├── turbo.json                          Pipeline: dev, build, typecheck, test, test:e2e
└── package.json                        Bun workspaces
```

| Item | Nilai |
|---|---|
| Package manager | **Bun** (`bun install`, `bun add`, `bunx`). Jangan pakai npm/pnpm/yarn |
| Runtime backend | Bun |
| Bahasa | TypeScript strict di semua app |
| Lint/format | Biome (root) untuk kode (`*.md` tidak diperiksa). **Jangan** menambah ESLint/Prettier/Oxlint ke app mana pun |
| Database dev | `postgres://khena:khena@localhost:5433/khena` |
| Database test | `postgres://khena:khena@localhost:5433/khena_test` |
| Object storage dev | MinIO `http://localhost:9010`, bucket `khena-media` (test: `khena-media-test`) dan `khena-private` (test: `khena-private-test`) tanpa akses publik, user/pass `minioadmin` |

Alur aplikasi:

```mermaid
flowchart LR
  WC[webclient<br/>Next.js] -- "fetch /api/*<br/>cookie khena.session_token" --> BE[backend<br/>Elysia]
  WA[webadmin<br/>Vite] -- "fetch /api/admin/*<br/>cookie khena-admin.session_token<br/>+ X-CSRF-Token" --> BE
  BE --> PG[(PostgreSQL)]
  BE --> S3[(S3 / MinIO)]
  BE --> MT[Midtrans]
  BE --> BS[Biteship]
  MT -- webhook --> BE
  WC -- "POST /api/logs" --> BE
  WA -- "POST /api/logs" --> BE
```

- **Semua data** webclient dan webadmin diambil dari backend dan **semua form** dikirim ke backend.
  Frontend tidak boleh punya database, API route yang menyimpan data, atau data dummy di production.
- Pengecualian satu-satunya: **keranjang belanja webclient** disimpan di `localStorage` (keputusan owner).

---

## 2. Perintah Verifikasi

Sebelum menyatakan **satu tahap** selesai, jalankan dari root dan pastikan semuanya hijau:

```bash
bun run check        # Biome: format + lint + organize imports (menulis perbaikan)
bun run verify       # biome ci + bun run arch + turbo typecheck + turbo test
```

Tambahan sesuai konteks:

| Kapan | Perintah |
|---|---|
| Mengubah schema DB | `bun run --cwd apps/backend db:generate` lalu `db:migrate` (lihat [bagian 11](#11-migrasi-database)) |
| Mengubah halaman webadmin/webclient | `bun run test:e2e` (butuh `bun run db:up`) |
| Mengubah dependency | `bun install` di root, lalu commit `bun.lock` |
| Mengubah tampilan webadmin/webclient (instruksi 10–17) | `bun run parity -- --grep <halaman>` (screenshot banding dengan project lama, lihat 10 §1) |

Kalau sebuah perintah gagal karena hal di luar perubahanmu (mis. docker mati), **laporkan**, jangan
mengakalinya dengan menonaktifkan test, menambah `// @ts-ignore`, `biome-ignore`, atau `any`.

---

## 3. Clean Architecture

Ketiga app memakai **empat layer yang sama**. Nama folder wajib persis seperti ini, karena
`scripts/check-architecture.ts` mengenali layer dari nama folder.

```
apps/<app>/src/
├── domain/           Aturan bisnis murni: entitas, value object, fungsi aturan, error domain,
│                     interface repository. TANPA framework, TANPA I/O.
├── application/      Use case (satu file = satu aksi), DTO input/output, dan PORT (interface)
│                     untuk semua hal di luar: repository, payment, storage, logger, clock, id.
├── infrastructure/   Implementasi port: Drizzle, better-auth, pino, S3, Midtrans, Biteship,
│                     axios, localStorage, dll.
├── presentation/     Pintu masuk: HTTP controller (backend), halaman/komponen/hook React (frontend).
│   (atau app/ di Next.js — diperlakukan sebagai presentation)
└── container.ts      COMPOSITION ROOT: satu-satunya tempat `new` adapter infrastructure dan
                      merangkainya ke use case. Boleh import semua layer.
```

### 3.1 Aturan dependensi (diperiksa otomatis oleh `bun run arch`)

```mermaid
flowchart RL
  P[presentation] --> A[application] --> D[domain]
  I[infrastructure] --> A
  I --> D
  P -. "lewat container.ts" .-> I
```

| Layer | Boleh import | Dilarang import |
|---|---|---|
| `domain` | `domain`, `@khena/shared` | layer lain, **semua paket npm**, `node:*`, global `Bun.*`, `fetch`, `Date.now()` langsung (pakai port `Clock`) |
| `application` | `domain`, `application`, `@khena/shared` | `infrastructure`, `presentation`, **semua paket npm** (zod, drizzle, axios, elysia, react, …) |
| `infrastructure` | `domain`, `application`, paket npm | `presentation` |
| `presentation` | `domain`, `application`, `container.ts`, paket npm UI/HTTP | `infrastructure` (ambil instance dari `container.ts`) |
| `container.ts` | semua | - |

Akibat praktis:

- Use case **tidak pernah** tahu ia dipanggil dari HTTP. Input-nya objek biasa, output-nya objek biasa,
  error-nya `DomainError` (bukan status HTTP).
- Validasi **bentuk** input (tipe, panjang, format) ada di presentation (skema Elysia `t` di backend,
  zod di frontend). Validasi **aturan bisnis** (stok cukup, status boleh berubah, SKU unik) ada di
  domain/application.
- Tipe dari `@khena/shared` boleh dipakai di semua layer karena paket itu TypeScript murni tanpa runtime
  dependency.
- Hal yang butuh paket luar di application (hash password, generate id, waktu sekarang, kirim log)
  **wajib** lewat port. Contoh: `IdGenerator`, `Clock`, `PasswordHasher`, `ActionLogger`.

### 3.2 Penamaan file

| Jenis | Pola nama | Contoh |
|---|---|---|
| Entitas/aturan domain | `<nama>.ts` | `domain/order/order.ts` |
| Interface repository (domain) | `<nama>.repository.ts` | `domain/catalog/product.repository.ts` |
| Use case | `<kata-kerja>-<objek>.use-case.ts` | `application/catalog/create-product.use-case.ts` |
| Port | `application/ports/<nama>.port.ts` | `application/ports/payment-gateway.port.ts` |
| Adapter | `<teknologi>-<nama>.ts` | `infrastructure/db/repositories/drizzle-product.repository.ts` |
| Controller backend | `<scope>-<modul>.controller.ts` | `presentation/http/modules/catalog/admin-product.controller.ts` |
| Test | `<file>.test.ts` di sebelah file yang dites | `create-product.use-case.test.ts` |
| Fake untuk test | `tests/fakes/<nama>.ts` | `tests/fakes/in-memory-product.repository.ts` |

Semua nama file **kebab-case**. Komponen React boleh `PascalCase.tsx`.

### 3.3 Bentuk use case

Semua use case (di ketiga app) mengikuti bentuk yang sama:

```ts
export class CreateProductUseCase implements UseCase<CreateProductInput, ProductDetail> {
  // Nama aksi untuk log. Format: <modul>.<entitas>.<aksi>, huruf kecil, snake_case per segmen.
  readonly name = "catalog.product.create";

  constructor(private readonly deps: {
    products: ProductRepository;
    categories: CategoryRepository;
    ids: IdGenerator;
    tx: TransactionManager;
  }) {}

  async execute(input: CreateProductInput, ctx: ActionContext): Promise<ProductDetail> {
    // ... aturan bisnis, lempar DomainError kalau gagal
  }
}
```

Di **frontend**, use case boleh berupa **fungsi** `(deps, input) => Promise<output>` (mis.
`createCategory(repo, input)`), karena tidak butuh `name` untuk log (nama aksi ada di `meta.action`
mutation TanStack Query) dan tidak butuh `ActionContext` (actor diketahui backend dari cookie).
Aturan layernya tetap sama: presentation memanggil use case, bukan repository/adapter langsung.

---

## 4. Kontrak API: Envelope

**Semua** endpoint backend memakai envelope di bawah. Tipe TypeScript-nya ada di `@khena/shared`
(`packages/shared/src/envelope.ts`) dan **wajib** dipakai oleh ketiga app.

### 4.1 Bentuk

Sukses, satu objek:

```json
{ "data": { "id": "0193...", "name": "Sofa" } }
```

Sukses, array (**selalu** dengan `meta`, termasuk list yang kecil):

```json
{
  "data": [{ "id": "0193..." }],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

Error:

```json
{ "error": { "code": "NOT_FOUND", "message": "product not found", "details": null } }
```

Aturan:

- Field error bernama **`message`** (tunggal). Keputusan owner: rule awal yang menulis `messages` adalah salah ketik.
- `message`: bahasa Inggris, huruf kecil, tanpa titik di akhir, aman ditampilkan (tanpa detail internal/SQL).
- `details`: `null`, kecuali untuk `VALIDATION_ERROR` (array `{ path, message }`) atau error yang
  instruksinya menyebut isi `details` secara eksplisit.
- Setiap endpoint yang mengembalikan array **wajib** menerima query `page` (default 1) dan `limit`
  (default 20, maksimum 100) dan mengembalikan `meta`. `totalPages = total === 0 ? 0 : ceil(total / limit)`.
- **Tidak ada** endpoint yang mengembalikan array telanjang atau objek tanpa `data`.
- Respons `204 No Content` **tidak dipakai**. Hapus data mengembalikan `200 { "data": { "id": "..." } }`.

### 4.2 Kode error dan status HTTP

| `code` | HTTP | Kapan |
|---|---|---|
| `VALIDATION_ERROR` | 422 | Skema body/query/params tidak valid (otomatis dari Elysia) |
| `BAD_REQUEST` | 400 | Input valid secara bentuk tapi melanggar aturan bisnis (stok kurang, status tidak boleh berubah) |
| `UNAUTHORIZED` | 401 | Tidak ada sesi / sesi tidak valid |
| `FORBIDDEN` | 403 | Sesi ada tapi tidak punya permission, atau CSRF tidak valid |
| `NOT_FOUND` | **404** | Data tidak ada (atau sudah soft delete), atau route tidak ada |
| `CONFLICT` | **409** | Data duplikat (SKU, slug, email), termasuk unique violation Postgres `23505` |
| `PAYLOAD_TOO_LARGE` | 413 | File/batch melebihi batas |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | Tipe file tidak diizinkan |
| `RATE_LIMITED` | 429 | Terlalu banyak request (endpoint log) |
| `CAPTCHA_FAILED` | 403 | Token Turnstile kosong, kedaluwarsa, sudah dipakai, atau ditolak (instruksi 29) |
| `CAPTCHA_UNAVAILABLE` | 503 | Verifikasi Turnstile tidak bisa dihubungi atau salah konfigurasi; request tetap ditolak (K64) |
| `SHIPPING_ERROR` | 502 | Biteship gagal |
| `PAYMENT_ERROR` | 502 | Midtrans gagal |
| `INTERNAL_ERROR` | 500 | Selain di atas. `message` selalu `"internal server error"` |

Client **wajib** membedakan error lewat `error.code`, bukan lewat teks `message`.

### 4.3 Pengecualian envelope (hanya ini, tidak boleh ditambah tanpa izin owner)

| Endpoint | Alasan |
|---|---|
| `/api/auth/*` (better-auth user), **kecuali** route milik repo | Format native better-auth, supaya `better-auth/client` bisa dipakai apa adanya |
| `/api/admin/auth/*` (better-auth admin), **kecuali** `GET /me` dan `GET /csrf` | Sama |
| Respons **sukses** berupa file (unduh media, ekspor/template CSV, CV pelamar, lampiran pesan, instruksi 11–16) | Isi file dikirim apa adanya dengan `Content-Type` dan `Content-Disposition`. Respons **error** endpoint yang sama tetap envelope. Keputusan K29 |
| `GET /api/admin/notifications/stream` (instruksi 20) | Server-Sent Events (`text/event-stream`). Error **sebelum** stream dimulai (401/403) tetap envelope. Keputusan K38 |

`GET /api/health` dan webhook Midtrans **tetap** memakai envelope.

---

## 5. Database: Soft Delete & Audit

### 5.1 Konvensi tabel

| Hal | Aturan |
|---|---|
| Nama tabel/kolom | `snake_case`, tabel jamak (`products`, `order_items`) |
| Primary key | `uuid`, diisi dari port `IdGenerator` (implementasi: `Bun.randomUUIDv7()`) |
| Uang | `bigint` rupiah dengan `{ mode: "number" }`. Tidak ada desimal, tidak ada `numeric` |
| Waktu | `timestamp with time zone` (`{ withTimezone: true }`), disimpan UTC |
| Status/enum | `varchar(30)`. Nilai sah didefinisikan di `@khena/shared/enums.ts`, dijaga di domain |
| Unique | **Partial**: `.where(sql\`${t.deletedAt} is null\`)`, supaya nilai milik baris terhapus bisa dipakai lagi |
| Index | Setiap FK diberi index. Setiap tabel diberi index `(deleted_at)` atau partial index yang relevan |

### 5.2 Kolom audit (WAJIB di semua tabel domain)

Didefinisikan sekali di `apps/backend/src/infrastructure/db/schema/audit-columns.ts` dan di-spread ke
setiap tabel:

| Kolom | Tipe | Diisi saat |
|---|---|---|
| `created_at` | timestamptz not null default now() | insert |
| `created_by` | varchar(320) not null | insert (actor) |
| `updated_at` | timestamptz not null default now() | insert & setiap update |
| `updated_by` | varchar(320) not null | insert & setiap update (actor) |
| `deleted_at` | timestamptz null | soft delete |
| `deleted_by` | varchar(320) null | soft delete (actor) |

`created_by` dan `updated_by` **not null**: setiap baris pasti punya pelaku (lihat [bagian 6](#6-actor-siapa-yang-melakukan-aksi)).

### 5.3 Soft delete

- **Tidak ada** `DELETE` SQL untuk tabel domain. Hapus = `UPDATE ... SET deleted_at = now(), deleted_by = <actor>, updated_at = now(), updated_by = <actor>`.
- Setiap query baca **wajib** memfilter `deleted_at IS NULL`, kecuali query yang memang untuk audit.
  Repository menyediakan helper `notDeleted(table)` supaya tidak lupa.
- Data yang dirujuk data lain **tidak** ikut terhapus diam-diam. Aturan cascade (mis. hapus produk →
  varian ikut soft delete) ditulis eksplisit di use case dan dijalankan dalam satu transaksi.
- Tabel penghubung (mis. `role_permissions`) juga soft delete. "Mengganti" isi relasi = soft delete
  baris lama yang tidak dipakai + insert baris baru.
- Tabel **ledger** (`stock_movements`) bersifat append-only: tidak pernah di-update atau dihapus.
  Koreksi = baris baru dengan quantity berlawanan. Kolom audit tetap ada.

### 5.4 Pengecualian (hanya ini)

| Tabel | Alasan | Konsekuensi |
|---|---|---|
| `auth_users`, `auth_sessions`, `auth_accounts`, `auth_verifications` | Milik better-auth (user). Library melakukan hard delete sesi | Tanpa kolom audit. Pelaku perubahan tetap tercatat di **log aksi** |
| `admin_auth_users`, `admin_auth_sessions`, `admin_auth_accounts`, `admin_auth_verifications` | Milik better-auth (admin) | Sama. Akun login admin yang dihapus di-hard delete (keputusan instruksi 01), sedangkan baris `administrators`-nya soft delete |

---

## 6. Actor: Siapa yang Melakukan Aksi

Actor didefinisikan di `apps/backend/src/domain/shared/actor.ts`:

```ts
export type Actor =
  | { kind: "admin"; id: string } // administrators.id
  | { kind: "user"; id: string } // auth_users.id (pengguna webclient yang login)
  | { kind: "guest"; email: string } // pembeli tanpa login, email dari form checkout (lowercase)
  | { kind: "system" } // seeder, sinkron permission saat start, job internal
  | { kind: "webhook"; provider: "midtrans" } // notifikasi payment gateway
  | { kind: "anonymous" }; // request publik tanpa sesi. TIDAK BOLEH menulis ke DB
```

Format string yang disimpan di kolom audit dan dicatat di log:

| `kind` | String | Contoh |
|---|---|---|
| `admin` | `admin:<id>` | `admin:0193a1b2-...` |
| `user` | `user:<id>` | `user:0193c3d4-...` |
| `guest` | `guest:<email>` | `guest:budi@example.com` |
| `system` | `system` | `system` |
| `webhook` | `<provider>` | `midtrans` |
| `anonymous` | `anonymous` | hanya di log, **tidak pernah** di kolom audit |

Aturan:

- Actor ditentukan **sekali** di presentation (plugin sesi) dan diteruskan lewat `ActionContext`
  ke use case → repository. **Tidak** memakai `AsyncLocalStorage` (berbeda dari backend lama).
- Repository write method **wajib** menerima `actor: Actor` (atau `ctx: ActionContext`) dan mengisi
  kolom audit lewat helper `auditInsert(actor)`, `auditUpdate(actor)`, `auditDelete(actor)`.
- Repository **menolak** actor `anonymous` untuk operasi tulis (lempar error internal), sebagai pengaman.

---

## 7. Logging: Semua Aksi Dicatat

Keputusan owner: log disimpan lewat **pino ke file** (plus stdout). Tidak ada tabel log di database dan
tidak ada layanan eksternal. **Semua** aksi di backend, webadmin, dan webclient dicatat.

### 7.1 Tempat penyimpanan

| Item | Nilai |
|---|---|
| Penulis | Hanya backend (pino). Frontend **mengirim** log ke backend lewat `POST /api/logs` |
| File | `apps/backend/logs/app.<yyyy-MM-dd>.<n>.log` (JSON per baris), rotasi harian oleh `pino-roll`, simpan 30 file |
| Stdout | Development: `pino-pretty`. Production: JSON |
| Level minimum | `info` di semua environment (supaya log aksi tidak hilang). `LOG_LEVEL` boleh menurunkan ke `debug`, **tidak boleh** menaikkan di atas `info` di production |
| Test | Logger diganti `InMemoryActionLogger` / level `silent`. Test **tidak** menulis file log |

### 7.2 Tiga jenis entri log

Setiap entri punya field `type`. Field lain wajib sesuai tabel.

| `type` | Ditulis oleh | Field wajib | Kapan |
|---|---|---|---|
| `request` | Plugin `request-logger` backend | `requestId`, `method`, `path`, `status`, `durationMs`, `actor` | Setiap HTTP request ke backend (termasuk 4xx/5xx dan better-auth) |
| `action` | `runAction()` di presentation backend | `requestId`, `action`, `actor`, `outcome` (`success`/`failure`), `durationMs`, `errorCode?`, `entityId?` | Setiap eksekusi use case backend |
| `client` | Endpoint `POST /api/logs` | `source` (`webclient`/`webadmin`), `event`, `level`, `path`, `clientTime`, `actor`, `requestId`, `context?` | Setiap aksi di frontend (lihat 7.4) |

Level: `info` untuk sukses, `warn` untuk 4xx / `outcome: failure` karena input, `error` untuk 5xx /
error tidak terduga (sertakan `err` agar stack tercatat).

### 7.3 Data yang DILARANG masuk log

Password, token apa pun (session, CSRF, snap token, API key), cookie, header `authorization`/`cookie`,
isi body request, query string mentah, isi file, nomor telepon, alamat lengkap. Logger backend
memasang `redact` untuk path-path ini sebagai lapis kedua, tetapi **lapis pertama adalah tidak
memasukkannya sama sekali**. Email boleh muncul **hanya** sebagai bagian string actor `guest:<email>`.

Pengecualian satu-satunya: `ConsoleMailer` saat `NODE_ENV=development` mencetak isi email (termasuk tautan
reset) ke stdout lewat `console`, **bukan** lewat logger dan tidak masuk file log (K45, instruksi 23).

### 7.4 Aksi frontend yang wajib dicatat

Kedua frontend punya port `ActionLogger` di `application/ports/action-logger.port.ts` dengan adapter
`HttpActionLogger` (batch, kirim tiap 5 detik / 20 entri / saat `pagehide`, `fetch` dengan
`keepalive: true` dan `credentials: "include"`).

| Event | Kapan | `context` |
|---|---|---|
| `page.view` | Setiap perpindahan route (termasuk load pertama) | `{ route }` (pola route, mis. `/products/[slug]`) |
| `<modul>.<aksi>.success` / `.failure` | Setiap mutation (otomatis lewat `MutationCache` TanStack Query, `meta.action`) | `{ entityId?, errorCode? }` |
| `query.failure` | Query gagal (otomatis lewat `QueryCache`) | `{ queryKey: <segmen pertama>, errorCode }` |
| `auth.sign_in.success` / `.failure`, `auth.sign_out`, `auth.sign_up.success` / `.failure` | Aksi auth | `{ errorCode? }` |
| `ui.<nama>.click` | Tombol penting yang bukan mutation: tambah ke keranjang, buka checkout, ubah jumlah, filter | `{ sku?, quantity? }` |
| `app.error` | Error boundary React, `window.onerror`, `unhandledrejection` | `{ name, message }` (message dipotong 200 karakter) |

Format nama event: `^[a-z0-9_]+(\.[a-z0-9_]+){1,4}$`. Nilai `context` hanya `string | number | boolean | null`,
maksimal 20 key, string maksimal 500 karakter (batas ada di `@khena/shared/logging.ts`).

---

## 8. Testing

| App | Jenis | Tool | Lokasi | Perintah |
|---|---|---|---|---|
| backend | **Unit** (wajib) | `bun test` | `src/**/*.test.ts` | `bun run --cwd apps/backend test` |
| backend | Integration (hanya yang diminta instruksi) | `bun test` + DB `khena_test` | `src/**/*.int.test.ts` | `bun run --cwd apps/backend test:integration` |
| webadmin | **E2E** (wajib) | Playwright | `apps/webadmin/e2e/*.spec.ts` | `bun run --cwd apps/webadmin test:e2e` |
| webclient | **E2E** (wajib) | Playwright | `apps/webclient/e2e/*.spec.ts` | `bun run --cwd apps/webclient test:e2e` |

### 8.1 Unit test backend

- **Setiap use case** punya file test yang mencakup: jalur sukses, **setiap** cabang `throw`, dan isi
  kolom audit/actor yang diteruskan ke repository.
- **Setiap fungsi aturan domain** (transisi status, hitung total, validasi SKU, dll.) punya test.
- Plugin HTTP (error envelope, CSRF, requirePermission, runAction) dites lewat `app.handle(new Request(...))`
  dengan container palsu.
- Test **tidak** menyentuh database, jaringan, file, atau waktu nyata. Pakai fake di `apps/backend/tests/fakes/`:
  `InMemory*Repository`, `FakeClock`, `SequentialIdGenerator`, `InMemoryActionLogger`, `FakePaymentGateway`,
  `FakeShippingRateProvider`, `InMemoryFileStorage`, `FakeTransactionManager`.
- Satu `describe` per use case, nama test berbahasa Indonesia: `it("menolak SKU yang sudah dipakai", ...)`.

### 8.2 E2E frontend

- Dijalankan terhadap **backend sungguhan** (port e2e `5100`) dengan database `khena_test` yang di-reset +
  di-seed oleh script `test:e2e` sebelum Playwright jalan, `PAYMENT_PROVIDER=fake`, `SHIPPING_PROVIDER=fake`,
  bucket `khena-media-test`. Jalankan e2e **setelah** menghentikan `bun run dev`.
- Setiap halaman/alur yang dibuat instruksi 07/08 dan 10–17 punya minimal satu skenario sukses dan satu skenario gagal.
- Sejak K19 teks UI berbahasa Inggris: saat sebuah halaman dirombak, selector e2e-nya (`getByRole(..., { name })`,
  `getByLabel`) ikut diperbarui ke teks baru di tahap yang sama.
- Selector memakai `getByRole`/`getByLabel`/`getByTestId`. **Jangan** memakai selector CSS kelas Mantine/Tailwind.
- E2E tidak boleh bergantung pada urutan antar file spec. Data yang dibuat test memakai nama unik
  (mis. `E2E Sofa ${Date.now()}`).

---

## 9. Konvensi Kode

- TypeScript strict + `noUncheckedIndexedAccess`. **Dilarang** `any`, `as unknown as`, `@ts-ignore`,
  `@ts-expect-error`, non-null assertion `!` (kecuali di test).
- Biome adalah satu-satunya linter/formatter. Jangan menonaktifkan rule. Kalau terpaksa, tanya owner.
- `console.*` dilarang di kode aplikasi (Biome `noConsole`), kecuali `console.error` di script CLI dan
  di kode webclient yang **hanya berjalan di server Next** (K30), serta `console.info` di `ConsoleMailer`
  yang hanya aktif di development (K59). Backend memakai logger, frontend
  memakai `ActionLogger`; kode yang berjalan di browser tidak boleh memakai `console.*`.
- Komentar kode **bahasa Indonesia**, menjelaskan **kenapa**, bukan apa.
- Pesan error API: bahasa Inggris, huruf kecil (`"product not found"`).
- Teks UI: **bahasa Inggris, identik dengan project lama** (K19, berlaku mulai instruksi 10). Halaman yang
  belum dirombak instruksi 10–17 boleh tetap berbahasa Indonesia sampai giliran instruksinya.
- Uang selalu integer rupiah. Format tampilan memakai `Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 })`.
- Tanggal di API: string ISO 8601 UTC. Tampilan di frontend memakai zona `Asia/Jakarta`.
- ENV dibaca **hanya** di `infrastructure/config/` (backend) atau `src/infrastructure/config/env.ts`
  (frontend), divalidasi saat start, lalu diteruskan lewat container. Tidak ada `process.env` /
  `import.meta.env` di tempat lain.
- Setiap app punya `.env.example` yang lengkap dan terdokumentasi. `.env` tidak pernah di-commit. `.env.test` (nilai dummy untuk test/e2e) di-commit.

---

## 10. Git

- Repo monorepo sudah di-`git init` oleh owner di root. Branch kerja: `main` (kecuali owner meminta lain).
- **Satu commit per tahap** yang selesai (setelah `bun run verify` hijau). **Jangan push.**
- Format pesan: Conventional Commits, deskripsi **bahasa Indonesia**, scope = app/paket:
  ```
  feat(backend): tambah use case checkout dan webhook midtrans

  Instruksi 06 tahap 4.
  ```
  Scope yang dipakai: `root`, `shared`, `backend`, `webadmin`, `webclient`, `docs`.
- Baris terakhir body menyebut nomor instruksi dan tahap.
- **Jangan commit**: `.env*` selain `.env.example` dan `.env.test` (`.env.test` hanya boleh berisi nilai dummy lokal), `logs/`, hasil build, `playwright-report/`, kredensial asli.
- `docs/` boleh dan sebaiknya ikut di-commit.
- Jangan `git push`, `git rebase`, `git reset --hard`, atau mengubah commit yang sudah ada.

---

## 11. Migrasi Database

- Schema Drizzle ada di `apps/backend/src/infrastructure/db/schema/`. Migrasi SQL di `apps/backend/drizzle/`.
- Model **boleh** menjalankan, **hanya terhadap database lokal docker**:
  - `bun run --cwd apps/backend db:generate` — setelah mengubah schema. **Baca** file SQL yang dihasilkan
    sebelum migrate. Kalau ada `DROP` yang tidak diminta instruksi, berhenti dan tanya.
  - `bun run --cwd apps/backend db:migrate` — ke DB dev.
  - `bun run --cwd apps/backend db:reset:test` — drop + migrate + seed DB `khena_test`.
- **Dilarang**: `db:push`, mengedit file migrasi yang sudah di-commit, menjalankan apa pun ke database
  selain `localhost:5433`, atau menjalankan migrasi production. Production dikerjakan owner.
- Satu tahap instruksi = paling banyak satu file migrasi baru (gabungkan perubahan schema dalam tahap itu).
- Beri nama migrasi: `bun run --cwd apps/backend db:generate --name <deskripsi_snake_case>`.

---

## 12. Kapan Harus Berhenti

Berhenti dan tanya owner (format di [README](README.md#cara-bertanya-ke-owner)) kalau:

1. API library berbeda dengan contoh di instruksi (mis. versi baru mengubah nama opsi) dan
   solusinya tidak jelas dari dokumentasi resmi di `node_modules/<paket>`.
2. Kamu perlu menambah dependency yang tidak disebut instruksi.
3. Kamu perlu menambah pengecualian aturan global (envelope, soft delete, audit, log, arsitektur).
4. Test yang sudah ada gagal dan perbaikannya mengubah perilaku yang sudah diminta instruksi sebelumnya.
5. Migrasi yang dihasilkan berisi `DROP`/`ALTER ... TYPE` yang tidak diminta.
6. Layanan luar (Midtrans, Biteship) merespons berbeda dari contoh di instruksi.

**Jangan** menebak, menonaktifkan pemeriksaan, atau mengubah instruksi sendiri.

---

## 13. Log Keputusan Owner

Keputusan di bawah **tidak boleh diubah** tanpa persetujuan owner. Tanggal: 2026-12-09.

| # | Keputusan |
|---|---|
| K1 | Monorepo dibangun **dari nol**. Project lama (`khena-backend`, `khena-backpanel`, `khena-website`) hanya referensi proses bisnis. **Direvisi K20** untuk kode presentation |
| K2 | Tooling: **Bun workspaces + Turborepo**. Biome untuk lint/format semua app |
| K3 | Cakupan: **MVP bertahap**. Fase 1 = fondasi, auth, RBAC, katalog (kategori, warna, produk, varian, stok, gambar), checkout + pembayaran, order. Modul lain di instruksi 09 |
| K4 | **Tanpa JWT.** Webclient dan webadmin memakai **dua instance better-auth berbeda** (mengadopsi instruksi 01) |
| K5 | Envelope error memakai `message` (tunggal). Endpoint native better-auth dikecualikan dari envelope |
| K6 | Log aksi disimpan lewat **pino ke file** (+ stdout). Frontend mengirim log ke backend |
| K7 | Payment **Midtrans Snap** + webhook. Ongkir **Biteship** (tarif termurah dari jne, jnt, sicepat) |
| K8 | Otorisasi webadmin: **RBAC** role + permission |
| K9 | Katalog MVP: kategori + warna + produk + varian (SKU, harga, stok ledger) + gambar |
| K10 | Checkout: **guest boleh**, keranjang di **localStorage** webclient. User login melihat riwayat order |
| K11 | Storage gambar: **S3-compatible**, MinIO lokal via docker-compose. Validasi tipe dari isi file (`file-type`) |
| K12 | Model **boleh** generate + migrate ke DB lokal. Production oleh owner |
| K13 | **Commit per tahap, tanpa push.** `docs/` boleh di-commit |
| K14 | `NOT_FOUND` → 404, `CONFLICT` → 409 |
| K15 | Actor audit berformat **`<tipe>:<id>`** (`admin:<id>`, `user:<id>`, `guest:<email>`, `system`, `midtrans`) |
| K16 | Unit test untuk backend, E2E (Playwright) untuk webadmin dan webclient |
| K17 | Semua app memakai clean architecture (domain, application, infrastructure, presentation) |

### 13.1 Keputusan tambahan (2026-12-10, berlaku untuk instruksi 10–17)

| # | Keputusan |
|---|---|
| K18 | Tampilan webadmin dan webclient **identik 100%** dengan `khena-backpanel` dan `khena-website`, termasuk halaman yang dibuat instruksi 07/08. Bukti: screenshot banding otomatis (instruksi 10 §1). **Direvisi K31** untuk perubahan yang diputuskan owner |
| K19 | Teks UI **bahasa Inggris** persis seperti project lama (mengganti aturan lama "Teks UI bahasa Indonesia"). Komentar kode, pesan commit, dan dokumen tetap bahasa Indonesia. Pesan error API tetap bahasa Inggris huruf kecil |
| K20 | Kode **presentation** lama (JSX, CSS, kelas Tailwind, tema Mantine, ikon, aset `public/`) serta tipe/fungsi murni tanpa I/O (entitas `domain/`, fungsi sort, format) **boleh disalin** lalu diadaptasi. Pemanggilan API, state server, auth, dan seluruh backend **ditulis ulang** mengikuti aturan 00 (layer, envelope, soft delete, audit, log) |
| K21 | Modul yang sudah ada (katalog, order, access) **boleh diperluas** mengikuti model data lama: kolom/tabel baru lewat migrasi baru. `DROP` hanya kalau instruksi menyebutnya eksplisit |
| K22 | Halaman placeholder backpanel (Settings General/Payments/Integrations/Shipping & Returns) disalin **sebagai placeholder**. Data dummy/hardcode di UI lama (mis. badge "12" di menu Orders, `SegmentBadge`) diganti data backend |
| K23 | Dokumen `../khena-backend/docs/` dan `issue.md` **tidak tersedia**. Proses bisnis diambil dari **kode** `khena-backend` (service, repository, controller). Instruksi bernomor menang kalau berbeda dengan kode lama |
| K24 | Route webclient mengikuti website lama (`/shop`, `/product/[sku]`, `/account`, `/checkout/finish`, …). Keranjang dan login/daftar memakai **drawer** seperti lama. Riwayat order (K10) tetap ada, di dalam `/account`, memakai gaya website lama |
| K25 | Form yang di website lama masih mock (permintaan katalog, newsletter) **disimpan ke backend** (tabel `leads`, `newsletter_subscribers`) dan tampil di webadmin (menu Newsletter). Site settings (interval carousel) menjadi konstanta config webclient |
| K26 | Email memakai port `Mailer`. Adapter dev/test menulis ke folder outbox lokal; SMTP production **di luar scope** (owner). **Direvisi K44–K45** (instruksi 23) |
| K27 | Semua penjualan (online, POS, order sales, marketplace) disimpan di tabel `orders` yang sama, dibedakan kolom `channel`. Tidak ada tabel `sales_orders` |
| K28 | Dependency yang **disebut eksplisit** di instruksi 10–17 boleh dipasang tanpa bertanya lagi. Dependency lain tetap mengikuti 00 §12 butir 2 |
| K29 | Respons **sukses** berupa file dikecualikan dari envelope (00 §4.3); respons error tetap envelope |

### 13.2 Keputusan tambahan (2026-12-11)

| # | Keputusan |
|---|---|
| K30 | `console.error` boleh dipakai di kode webclient yang hanya berjalan di server Next (00 §9), misalnya saat gagal memuat data untuk server component. Alasannya: kalau backend tidak bisa dihubungi, log tidak bisa dikirim ke sana, jadi keluaran server Next satu-satunya jejak. Larangan di §7.3 (data sensitif) tetap berlaku |

### 13.3 Keputusan tambahan (2026-12-11, berlaku untuk instruksi 18–27)

| # | Keputusan |
|---|---|
| K31 | Tampilan **boleh berbeda** dari project lama hanya untuk perubahan yang diputuskan owner, dan setiap perbedaan dicatat di `tools/visual-parity/helpers/divergences.ts` dengan nomor keputusannya. Elemen yang berubah/hilang → app lama di-patch saat parity; elemen yang hanya ada di app baru → disembunyikan di kedua app; halaman baru/berubah besar → spec `*.regression.ts` dibanding screenshot app baru yang di-commit (instruksi 18 §1) |
| K32 | Janji yang tidak dijalankan sistem dihapus dari storefront (bar "complimentary delivery", "10% off your first order", "Pickup available"). Gratis ongkir **hanya** lewat kode promo `free_shipping`. Checkout tidak punya opsi ambil di toko |
| K33 | Fitur waitlist **ditunda** (09). Produk habis menampilkan tombol nonaktif "Sold Out" |
| K34 | PDF katalog diupload lewat CMS (page `catalogue`, section `file`, maks 50 MB). Ukuran dan jumlah halaman dihitung backend saat upload dengan paket `pdf-lib` |
| K35 | Data kontak/identitas toko di webclient disimpan di satu object `SITE_INFO` (`presentation/lib/site-info.ts`), bukan env/CMS. Nomor WhatsApp tetap di env |
| K36 | Menu sidebar Settings menjadi **satu** item; halaman `/settings/:tab` dengan tab datar General, Payments, Integrations, Shipping & Returns (tetap placeholder, K22), Users, Roles |
| K37 | Halaman Profile admin: nama bisa diubah, email dan role read-only, ganti password di halaman yang sama. Menu dropdown "Users and Roles" membuka tab Users/Roles |
| K38 | Notifikasi admin disimpan di DB dengan status dibaca per admin, dikirim realtime lewat **SSE**. Backend satu instance: penyiar di memori lewat port (multi-instance di 09). Endpoint stream dikecualikan dari envelope (§4.3) |
| K39 | Diskon `vip_customer` berlaku untuk customer dengan lifetime value ≥ Rp100.000.000 (webclient: harus login). Diskon `newsletter_subscribers` berlaku kalau email pembeli (login atau guest) terdaftar di newsletter |
| K40 | Pengiriman email production dikerjakan di instruksi **23** (Resend/Mailtrap, K44), setelah 22 |
| K41 | Beranda admin tanpa `dashboard.read` → redirect ke menu sidebar pertama yang punya permission dan boleh dibuka; tidak ada → sapaan. "Go Back" kembali ke halaman sebelumnya atau `/`. "Send email" customer memakai `mailto:` |
| K42 | Duplikat produk: admin mengisi nama + base SKU baru; SKU varian = base baru + akhiran lama; salinan Draft, stok 0; ikut disalin data produk, varian, gambar (objek storage dipakai bersama), media, care instruction; collection tidak ikut. Permission `product.create` |
| K43 | Alt text hero (Main/Bottom Hero) disimpan sebagai `image: { url, alt }` seperti Signature; baris lama dikonversi migrasi data (alt = headline) |
| K44 | Email memakai **Resend** sebagai layanan utama. Adapter **Mailtrap** (mode `sending` dan `sandbox`) disiapkan sebagai alternatif. Satu driver aktif dipilih lewat `MAILER_DRIVER`, tanpa failover otomatis. Adapter memakai `fetch`, tanpa SDK |
| K45 | Development memakai driver `console`: email dicetak ke stdout (bukan logger/file log). `outbox` tetap untuk test/e2e. Config menolak `console` di luar development dan `outbox` di production |
| K46 | Checkout **online** sukses (guest maupun user login) → email konfirmasi order ke pembeli: invoice, ringkasan item + total, tautan bayar, tautan lacak `/account/orders/<invoice>?token=<token>`. Dikirim setelah transaksi commit, fire-and-forget (gagal → log `mail.send_failed` tanpa email/token/tautan). Token tidak boleh masuk log. POS/order sales/marketplace tidak mengirim email |
| K47 | Build production webclient **gagal** kalau `NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER` kosong, placeholder, atau tidak cocok `^62[0-9]{8,13}$`. Development/test boleh placeholder |
| K48 | User webclient yang login bisa ganti password di tab Profile `/account` (Current/New/Confirm, aturan sama dengan sign-up, `revokeOtherSessions: true`). Section baru dicatat sebagai divergensi parity (K31) |
| K49 | Care instruction dikelola admin (menu Care Instructions, CRUD + urutan, permission `care_instruction.create/update/delete`). Seed wajib mengisi daftar default berbahasa Inggris bila kosong. Hapus care instruction yang dipakai produk → 409 |
| K50 | Perbaikan temuan uji browser di instruksi 25–27 yang membuat tampilan berbeda dari app lama disetujui sebagai divergensi K31; tetap dicatat di `divergences.ts` atau dipindah ke spec regresi |
| K51 | Invoice pelanggan mencetak catatan pengiriman pembeli (`delivery_notes`); catatan internal admin (`orders.note`) tidak pernah tercetak di dokumen pelanggan |
| K52 | Statistik customer tetap dari order completed (14); label UI menjadi `Completed Orders` dan Lifetime Value diberi keterangan `From completed orders` |
| K53 | Storefront diperbarui on-demand: backend memanggil `POST /api/revalidate` webclient (secret bersama) setelah perubahan admin; cache 300 detik tetap sebagai cadangan; kegagalan tidak menggagalkan aksi admin. **Dicabut K60** |
| K54 | Semua teks UI webadmin dan webclient berbahasa Inggris (K19), termasuk teks berbahasa Indonesia yang dulu disalin dari app lama |

### 13.4 Keputusan tambahan (2026-12-12, setelah instruksi 18–27 selesai)

| # | Keputusan |
|---|---|
| K55 | Menekan Enter di langkah Details checkout hanya membuka Review. Order hanya bisa dibuat dari langkah Review |
| K56 | Kartu dashboard dan Pending Tasks "Orders awaiting …" menghitung order `pending` saja (sama dengan tautannya). Badge sidebar dan tab di halaman Orders tidak berubah |
| K57 | Menu sidebar mengikuti izin route-nya: Purchasing butuh `purchase_order.read`, Departments & Types butuh `department.read` |
| K58 | Katalog PDF punya tombol Publish/Unpublish; upload pertama berstatus draft dan Save tidak mengubah status. Sampul katalog dibuat dari halaman pertama PDF di browser admin (`pdfjs-dist`, boleh dipasang) dan dipakai storefront |
| K59 | Pengecualian lint `console.info` untuk `console-mailer.ts` disetujui karena hanya dipakai saat development (K45) |

### 13.5 Keputusan tambahan (2026-12-28, berlaku untuk instruksi 28)

| # | Keputusan |
|---|---|
| K60 | Sistem revalidate storefront **dihapus seluruhnya** (mencabut K53) karena data storefront sering basi: endpoint `POST /api/revalidate`, secret bersama, tag cache, dan pemicunya di backend. Jangan dihidupkan lagi tanpa persetujuan owner |
| K61 | Storefront **tanpa cache data**: fetch server memakai `no-store` dan semua halaman dirender per request. Beban backend yang naik dan tidak adanya data cadangan saat backend mati diterima owner |

### 13.6 Keputusan tambahan (2026-12-28, berlaku untuk instruksi 29)

| # | Keputusan |
|---|---|
| K62 | Cloudflare Turnstile dipasang di delapan form storefront: kontak, lamaran kerja, permintaan katalog, newsletter, sign in, daftar akun, lupa password, dan checkout (hanya saat order dibuat). Form lain tidak, kecuali login webadmin (K66) |
| K63 | Tampilan Turnstile **muncul bila perlu** (mode Managed, `interaction-only`): kotak centang hanya terlihat kalau Cloudflare meminta interaksi |
| K64 | Kalau Cloudflare tidak bisa dihubungi, request **ditolak** dan form menampilkan pesan coba lagi. Tidak ada jalan pintas yang meloloskan request |
| K65 | Kunci Turnstile asli dibuat owner untuk domain onrender dan production, lalu diisi langsung di Render. Development, test, dan e2e memakai kunci uji resmi Cloudflare |
| K66 | Login webadmin juga memakai Turnstile dengan aturan yang sama. Selama Cloudflare tidak bisa dihubungi, admin tidak bisa login; sesi yang sudah ada tetap jalan |

### 13.7 Keputusan tambahan (2026-12-29, berlaku untuk instruksi 30)

| # | Keputusan |
|---|---|
| K67 | CV pelamar dan lampiran pesan kontak disimpan di bucket terpisah **tanpa akses publik** (`S3_PRIVATE_BUCKET`), bukan di bucket media. Backend menolak start kalau env itu kosong atau sama dengan `S3_BUCKET` |
| K68 | File privat hanya diunduh lewat endpoint admin backend, dengan sesi dan permission diperiksa di setiap unduhan. Presigned URL **tidak** dipakai |
| K69 | Satu kredensial S3 dipakai untuk bucket media dan bucket privat |

### 13.8 Keputusan tambahan (2026-12-29, berlaku untuk instruksi 31)

| # | Keputusan |
|---|---|
| K70 | Upload dari webadmin maksimal **500 MB** per file, kecuali katalog PDF (tetap 50 MB, K34) dan impor CSV (tetap 10 MB). Batas form publik di webclient tetap 5 MB |
| K71 | File besar dikirim per 10 MB lewat backend. File besar dari Pages memakai tabel dan endpoint sendiri dengan permission `page.update`, dan **tidak** tampil di Media Library |
| K72 | Batas 10 MB impor CSV ditegakkan backend, bukan hanya browser. Isi CSV **tidak** diperiksa magic byte-nya |
| K73 | Tipe file ditentukan dari magic byte, bukan nama atau `Content-Type`. Diperiksa di browser (webadmin dan webclient) saat file dipilih dan **selalu** diperiksa ulang di backend |
