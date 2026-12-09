# 04 — Backend: Auth (Dua Instance better-auth) & RBAC

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai dengan kondisi codebase atau
> perilaku library, **berhenti dan tanyakan**, jangan menebak.

## Hubungan dengan Instruksi Sebelumnya

1. **03 harus sudah selesai.** Semua pola di [03 §6](03-backend-fondasi.md#6-pola-modul-wajib-ditiru-instruksi-0406)
   (DTO → domain → schema → repository → use case → controller → container) dipakai di sini.
2. Instruksi ini adalah **kelanjutan langsung dari instruksi lama 01**
   (`../khena-backend/docs/instruksi/01-auth-admin-better-auth.md`). Instruksi 01 tidak dikerjakan di
   repo lama. Keputusan dan fakta terverifikasinya **diadopsi** di sini untuk backend baru. Baca
   bagian 0–1 dokumen 01 sekali untuk memahami latar belakangnya, tetapi **jangan** mengikuti path
   file atau langkah migrasinya (itu untuk kode lama).
3. Keputusan owner K4 (tanpa JWT, dua instance better-auth) dan K8 (RBAC) berlaku.

## 0. Ringkasan

Backend punya **dua sistem auth yang terpisah penuh**, keduanya better-auth:

| | Auth user (webclient) | Auth admin (webadmin) |
|---|---|---|
| File instance | `src/infrastructure/auth/user-auth.ts` → `createUserAuth()` | `src/infrastructure/auth/admin-auth.ts` → `createAdminAuth()` |
| Base path | `/api/auth` | `/api/admin/auth` |
| Secret | `BETTER_AUTH_SECRET` | `ADMIN_BETTER_AUTH_SECRET` |
| Cookie sesi | `khena.session_token` | `khena-admin.session_token` |
| Tabel | `auth_users`, `auth_sessions`, `auth_accounts`, `auth_verifications` | `admin_auth_users`, `admin_auth_sessions`, `admin_auth_accounts`, `admin_auth_verifications` |
| Tertaut ke tabel domain | - (MVP belum ada tabel customer) | `administrators.auth_user_id` |
| Trusted origin | `APP_PUBLIC_URL` | `ADMIN_APP_URL` |
| Umur sesi | 7 hari, diperpanjang setelah 1 hari | 14 hari, diperpanjang setelah 1 hari |
| Sign-up mandiri | Ya | **Tidak** (admin dibuat admin lain) |
| Otorisasi | Login / tidak (`requireUser`, `optionalUser`) | RBAC (`requirePermission`) + CSRF |
| Endpoint better-auth yang dibuka | `/sign-up/email`, `/sign-in/email`, `/sign-out`, `/get-session`, `/update-user`, `/change-password` | `/sign-in/email`, `/sign-out`, `/get-session`, `/change-password` |

Endpoint milik repo (memakai envelope):

| Method | Path | Guard | Isi |
|---|---|---|---|
| GET | `/api/admin/auth/me` | `requireAdmin` | Admin yang login + permission |
| GET | `/api/admin/auth/csrf` | `requireAdmin` | CSRF token baru |
| GET/POST/PATCH/DELETE | `/api/admin/administrators[/:id]` | `requirePermission: administrator.*` | CRUD administrator |
| GET/POST/PATCH/DELETE | `/api/admin/roles[/:id]` | `requirePermission: role.*` | CRUD role + permission-nya |
| GET | `/api/admin/permissions` | `requirePermission: permission.read` | Daftar permission |

---

## 1. Perbandingan dengan Instruksi 01

Kolom "Status" — **Sama**: ikuti persis seperti 01. **Berubah**: ikuti versi monorepo.

| # | Hal | Instruksi 01 | Monorepo (04) | Status |
|---|---|---|---|---|
| 1 | Tabel better-auth admin terpisah `admin_auth_*`, ditautkan lewat `administrators.auth_user_id` (text, nullable, unik penuh, FK `ON DELETE SET NULL`) | ✔ | ✔ | Sama |
| 2 | Kontrak native better-auth, sesi cookie httpOnly, tanpa access/refresh token | ✔ | ✔ | Sama |
| 3 | CSRF signed double submit (`X-CSRF-Token`), HMAC terikat ke `admin_auth_sessions.id` | ✔ | ✔ | Sama |
| 3a | Cookie CSRF dibaca JS frontend (`httpOnly: false`) | ✔ | Token dikirim di **body** `GET /csrf`, cookie `khena-admin.csrf` **httpOnly** | Berubah |
| 3b | Macro terpisah `csrf: true` | ✔ | CSRF **otomatis** di `requirePermission`/`requireAdmin` untuk method selain GET/HEAD/OPTIONS (tidak bisa lupa dipasang) | Berubah |
| 4 | Sesi admin 14 hari, `updateAge` 1 hari | ✔ | ✔ | Sama |
| 5 | Whitelist admin: sign-in email, sign-out, get-session, change-password. Lainnya 404 lewat `hooks.before` | ✔ | ✔ (+ whitelist juga untuk user) | Sama |
| 6 | Password direset / admin lama tanpa akun login | ✔ | Tidak relevan (DB baru). Setiap admin **selalu** dibuat dengan password | Berubah |
| 7 | Instance user tidak diubah, cookie prefix default `better-auth` | ✔ | Instance user baru, cookie prefix `khena` | Berubah |
| A2 | Sumber kebenaran `name`/`email` admin = `administrators`; `admin_auth_users` salinan | ✔ | ✔ | Sama |
| A3 | Email admin disimpan lowercase | ✔ | ✔ (berlaku juga untuk user) | Sama |
| A4 | Hash `Bun.password` (argon2id) untuk better-auth admin **dan** kode kita | ✔ | ✔ lewat port `PasswordHasher` | Sama |
| - | Handler admin dipasang `.all("/admin/auth/*", ..., { parse: "none" })` | ✔ | ✔, dan handler **user juga** memakai `.all("/auth/*")` (bukan `.mount()`), sehingga path tak dikenal di `/api` mendapat 404 envelope | Berubah |
| - | `AdminAuthRepository` menulis langsung ke `admin_auth_*` dalam transaksi yang sama dengan `administrators` | ✔ | ✔ sebagai `AdminLoginRepository` (domain interface) | Sama |
| - | Ganti password oleh admin lain memutus semua sesi; hapus admin = soft delete `administrators` + hard delete akun login | ✔ | ✔ | Sama |
| - | Tidak bisa menghapus diri sendiri | 400 `CONFLICT` | 400 `BAD_REQUEST` (`BusinessRuleError`) | Berubah |
| - | Login gagal → `401 INVALID_EMAIL_OR_PASSWORD` (format better-auth) | ✔ | ✔ | Sama |
| - | `GET /csrf` tanpa sesi → 401 | ✔ | ✔ | Sama |
| - | Actor audit = email admin (`setActor`) | ✔ | `admin:<administrators.id>` lewat `setRequestActor` | Berubah |
| - | Endpoint baca admin tanpa autentikasi (temuan backend lama) | ada | **Tidak ada.** Semua `/api/admin/*` wajib sesi | Berubah |

### Fakta terverifikasi dari 01 (diuji di better-auth 1.7.1 + Elysia 1.4.28)

Versi yang terpasang di monorepo kemungkinan lebih baru. Fakta berikut **diasumsikan masih berlaku**,
dan **diverifikasi ulang** lewat checklist di [§9](#9-tahap-8--checklist-pengujian-manual). Kalau ada
yang berbeda, berhenti dan tanya.

| Fakta | Akibat |
|---|---|
| `.mount(path, handler)` memotong prefix URL sehingga `basePath` tidak cocok | Jangan pakai `.mount()` |
| `new Elysia().all("/admin/auth/*", ({ request }) => handler(request), { parse: "none" })` meneruskan path dan body utuh; route spesifik `GET /admin/auth/me` dan `/csrf` **tetap menang** atas wildcard | Pakai pola ini untuk kedua instance |
| `hooks.before` yang melempar `APIError("NOT_FOUND")` menutup endpoint, termasuk route berparameter. `auth.api.getSession()` dari server tetap jalan karena path-nya `/get-session` | Whitelist di `hooks.before`, **bukan** `disabledPaths` |
| `advanced.cookiePrefix: "khena-admin"` → cookie `khena-admin.session_token` | Cookie kedua instance tidak saling menimpa |
| Lookup email sign-in memakai `email.toLowerCase()` | Simpan email lowercase |
| Akun credential: `providerId: "credential"`, `issuer: "local:credential"`, `accountId: <userId>`, `password: <hash>` | Dipakai `DrizzleAdminLoginRepository` |
| POST **dengan cookie** tanpa header `Origin` → `403 MISSING_OR_NULL_ORIGIN`; origin asing → `403 INVALID_ORIGIN` | Saat tes `curl`, **selalu** kirim `-H "Origin: ..."` |
| Skema tabel better-auth di-generate dengan paket **`auth`** (`bunx auth@latest generate`), **bukan** `@better-auth/cli` (berhenti di 1.4.x dan tidak punya kolom `issuer`) | Lihat tahap 2 |

---

## 2. Tahap 1 — ENV, config auth, port

### 2.1 ENV baru

Tambahkan ke `.env.example` (dan `.env`, `.env.test` dengan nilai dummy berbeda; di `.env.test`, `BETTER_AUTH_URL=http://localhost:5100`):

```
# --- Auth -------------------------------------------------------------
# Base URL server ini (dipakai kedua instance better-auth).
BETTER_AUTH_URL=http://localhost:5000
# Secret better-auth USER webclient (min. 32 karakter).
BETTER_AUTH_SECRET=
# Secret better-auth ADMIN webadmin (min. 32 karakter, WAJIB beda dari BETTER_AUTH_SECRET).
ADMIN_BETTER_AUTH_SECRET=
# Secret HMAC token CSRF admin (min. 32 karakter, beda dari dua secret di atas).
CSRF_SECRET=
# true di production (HTTPS). Cookie menjadi Secure dan bernama __Secure-*.
COOKIE_SECURE=false
```

Buat secret dengan: `bun -e 'console.log(require("node:crypto").randomBytes(32).toString("base64"))'`.

### 2.2 `AppConfig`

Tambahkan ke `AppConfig` di `infrastructure/config/env.ts`:

```ts
auth: {
  baseUrl: string;              // BETTER_AUTH_URL
  userSecret: string;           // BETTER_AUTH_SECRET
  adminSecret: string;          // ADMIN_BETTER_AUTH_SECRET
  csrfSecret: string;           // CSRF_SECRET
  cookieSecure: boolean;        // COOKIE_SECURE === "true"
};
```

`loadConfig()` **melempar** kalau salah satu secret < 32 karakter, atau kalau ada dua secret yang sama.

### 2.3 Port baru (`src/application/ports/`)

```ts
// password-hasher.port.ts
export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(data: { hash: string; password: string }): Promise<boolean>;
}

// csrf-token.port.ts
/** Token CSRF signed double submit, terikat ke id sesi admin (OWASP). */
export interface CsrfTokens {
  issue(sessionId: string): string;
  verify(token: string, sessionId: string): boolean;
}

// auth-session.port.ts
/** Sesi better-auth USER yang valid. */
export interface UserSession {
  sessionId: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
}
/** Sesi better-auth ADMIN yang valid (belum dicek ke tabel administrators). */
export interface AdminAuthSession {
  sessionId: string;
  authUserId: string;
}
export interface SessionReader<T> {
  /** null kalau tidak ada sesi / sesi tidak valid. `headers` = request.headers (objek Headers). */
  read(headers: Headers): Promise<T | null>;
}
```

**Selesai jika:** typecheck bersih; server menolak start tanpa `ADMIN_BETTER_AUTH_SECRET`. Commit bersama tahap 2.

---

## 3. Tahap 2 — Schema DB

### 3.1 `schema/auth-user.ts` dan `schema/auth-admin.ts` (milik better-auth)

- `auth-admin.ts`: **salin persis** isi `src/models/admin-auth-schema.ts` dari instruksi 01 bagian 3.1
  (tabel `admin_auth_users`, `admin_auth_sessions`, `admin_auth_accounts` dengan kolom `issuer`,
  `admin_auth_verifications`, dan relasinya). Ganti komentar path agar menunjuk ke file monorepo.
- `auth-user.ts`: struktur yang sama dengan nama tabel `auth_users`, `auth_sessions`, `auth_accounts`,
  `auth_verifications`, **ditambah** kolom `phone: text("phone").notNull()` di `auth_users` dan
  unique index penuh `uniqueIndex("auth_users_phone_unique").on(table.phone)` (blok tambahan lokal,
  beri komentar "TAMBAHAN LOKAL — hilang kalau file di-generate ulang").
- Di kepala kedua file tulis: tabel milik library, konvensi audit/soft delete **tidak berlaku**
  (00 §5.4), dan cara generate ulang (3.3).

### 3.2 `schema/access.ts`

| Tabel | Kolom (TS → DB) | Catatan |
|---|---|---|
| `roles` | `id` uuid PK, `name` varchar(100), `description` text null, `isSystem` → `is_system` boolean default false, `...auditColumns` | Partial unique `roles_name_unique` on `lower(name)` where `deleted_at is null` |
| `permissions` | `id` uuid PK, `code` varchar(100), `module` varchar(50), `action` varchar(50), `...auditColumns` | Partial unique `permissions_code_unique` on `code` where not deleted |
| `role_permissions` | `id` uuid PK, `roleId` → `role_id` uuid FK roles, `permissionId` → `permission_id` uuid FK permissions, `...auditColumns` | Partial unique `(role_id, permission_id)` where not deleted; index `role_id` |
| `administrators` | `id` uuid PK, `name` varchar(255), `email` varchar(320), `roleId` → `role_id` uuid FK roles **not null**, `authUserId` → `auth_user_id` text FK `admin_auth_users.id` `onDelete: "set null"`, `...auditColumns` | Partial unique `administrators_email_unique` on `email` where not deleted; **unique penuh** `administrators_auth_user_id_unique` on `auth_user_id` (alasan di 01 §3.2); index `role_id` |

Tambahkan `auth-user`, `auth-admin`, `access` ke `schema/index.ts`.

### 3.3 Verifikasi schema better-auth dengan CLI

Instance better-auth berupa fungsi pabrik, sedangkan CLI butuh default export. Buat
`scripts/auth-cli/user-auth.cli.ts` dan `scripts/auth-cli/admin-auth.cli.ts` (dibuat **setelah** tahap 3
selesai, karena butuh `createUserAuth`/`createAdminAuth`):

```ts
// scripts/auth-cli/admin-auth.cli.ts — hanya untuk `bunx auth generate`.
import { createDb } from "../../src/infrastructure/db/client";
import { loadConfig } from "../../src/infrastructure/config/env";
import { createAdminAuth } from "../../src/infrastructure/auth/admin-auth";
import { BunPasswordHasher } from "../../src/infrastructure/auth/bun-password-hasher";

const config = loadConfig();
export default createAdminAuth({ db: createDb(config.databaseUrl).db, config, hasher: new BunPasswordHasher() });
```

Lalu bandingkan:

```bash
cd apps/backend
bunx auth@latest generate --config scripts/auth-cli/admin-auth.cli.ts --output /tmp/admin-auth-check.ts -y
bunx auth@latest generate --config scripts/auth-cli/user-auth.cli.ts --output /tmp/user-auth-check.ts -y
```

Kolom/tabel di hasil CLI harus sama dengan file manual (abaikan urutan dan format). Kalau CLI
menghasilkan kolom **tambahan**, tambahkan kolom itu ke file manual. Kalau CLI gagal jalan, laporkan
errornya ke owner dan lanjutkan dengan schema manual.

### 3.4 Migrasi

`bun run --cwd apps/backend db:generate --name auth_and_access` → periksa SQL (hanya `CREATE`) →
`db:migrate`.

**Selesai jika:** migrasi sukses di DB dev; `\dt` di psql menampilkan 12 tabel baru.
Commit: `feat(backend): schema auth user, auth admin, dan rbac`.

---

## 4. Tahap 3 — Infrastructure auth

### 4.1 `infrastructure/auth/bun-password-hasher.ts`

```ts
/**
 * Satu-satunya tempat algoritma hash password ditentukan (A4 instruksi 01).
 * Dipakai better-auth admin (sign-in, change-password) DAN use case
 * administrator (buat admin / set password), supaya hash yang ditulis kode
 * kita selalu bisa diverifikasi better-auth, dan sebaliknya.
 */
export class BunPasswordHasher implements PasswordHasher {
  hash(password: string) {
    return Bun.password.hash(password);
  }
  verify(data: { hash: string; password: string }) {
    return Bun.password.verify(data.password, data.hash);
  }
}
```

Auth **user** memakai hasher default better-auth (tidak perlu custom).

### 4.2 `infrastructure/auth/hmac-csrf-tokens.ts`

Port dari `../khena-backend/src/auth/csrf.ts` (kode lama, sudah teruji): `buildMessage` format OWASP
`len!sessionId!len!random`, HMAC-SHA256 dengan `config.auth.csrfSecret`, token `"<hmac>.<random32byteHex>"`,
verifikasi `timingSafeEqual`. Bungkus sebagai `class HmacCsrfTokens implements CsrfTokens`.

### 4.3 `infrastructure/auth/admin-auth.ts`

Ambil kode instruksi 01 bagian 4.2 dan ubah menjadi fungsi pabrik:

```ts
export function createAdminAuth(deps: { db: Db; config: AppConfig; hasher: PasswordHasher }) {
  const { db, config, hasher } = deps;
  return betterAuth({
    appName: "Khena Admin",
    secret: config.auth.adminSecret,
    baseURL: config.auth.baseUrl,
    basePath: "/api/admin/auth",
    trustedOrigins: [config.adminAppUrl],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { admin_auth_users, admin_auth_sessions, admin_auth_accounts, admin_auth_verifications },
    }),
    user: { modelName: "admin_auth_users" },
    session: { modelName: "admin_auth_sessions", expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24 },
    account: { modelName: "admin_auth_accounts" },
    verification: { modelName: "admin_auth_verifications" },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      password: { hash: (p) => hasher.hash(p), verify: (d) => hasher.verify(d) },
    },
    advanced: {
      cookiePrefix: "khena-admin",
      database: { generateId: () => Bun.randomUUIDv7() },
      defaultCookieAttributes: { sameSite: "lax", secure: config.auth.cookieSecure },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!ADMIN_ALLOWED_PATHS.has(ctx.path)) throw new APIError("NOT_FOUND");
      }),
    },
  });
}

export type AdminAuth = ReturnType<typeof createAdminAuth>;
```

`ADMIN_ALLOWED_PATHS` dan komentar alasannya disalin dari 01 bagian 4.2.

### 4.4 `infrastructure/auth/user-auth.ts`

Pola sama dengan admin, perbedaannya:

| Opsi | Nilai |
|---|---|
| `appName` | `"Khena"` |
| `secret` / `basePath` / `trustedOrigins` | `config.auth.userSecret` / `"/api/auth"` / `[config.appPublicUrl]` |
| tabel | `auth_*`; `user.additionalFields.phone = { type: "string", required: true, input: true }` |
| `session` | `expiresIn` 7 hari, `updateAge` 1 hari |
| `emailAndPassword` | `enabled`, `minPasswordLength: 8`, `maxPasswordLength: 128`, `autoSignIn: true`, `requireEmailVerification: false`. **Tanpa** `sendResetPassword` (reset password = fase lanjutan, 09) |
| `advanced.cookiePrefix` | `"khena"` |
| Whitelist `USER_ALLOWED_PATHS` | `/sign-up/email`, `/sign-in/email`, `/sign-out`, `/get-session`, `/update-user`, `/change-password` |

`hooks.before` (setelah cek whitelist), meniru `../khena-backend/src/auth/user-auth.ts`:

- `ctx.path === "/sign-up/email"` → `policy.validateSignUp(ctx.body)`, lalu kembalikan body yang sudah
  dinormalisasi (`{ context: { ...ctx, body: { ...ctx.body, ...normalized } } }`).
- `ctx.path === "/update-user"` → ambil sesi dengan `getSessionFromCtx(ctx)` (tanpa sesi →
  `APIError("UNAUTHORIZED")`), lalu `policy.validateProfileUpdate(ctx.body, session.user.id)`.
- `DomainError` dari policy diterjemahkan ke `APIError` (`UNAUTHORIZED` → `"UNAUTHORIZED"`, lainnya
  `"BAD_REQUEST"`, dengan `{ message: error.message }`). Error lain dilempar ulang apa adanya (jadi 500,
  detail internal tidak bocor). Ini fungsi `toApiError()` yang sama dengan kode lama.

`policy` adalah `UserAccountPolicy` (5.1) yang diteruskan lewat parameter pabrik:
`createUserAuth({ db, config, policy })`.

### 4.5 Session reader

`infrastructure/auth/better-auth-session-readers.ts`:

- `UserSessionReader implements SessionReader<UserSession>`: `userAuth.api.getSession({ headers })`
  → petakan ke `UserSession` (phone dari `user.phone`). null kalau tidak ada.
- `AdminSessionReader implements SessionReader<AdminAuthSession>`: `adminAuth.api.getSession({ headers })`
  → `{ sessionId: session.id, authUserId: user.id }`.

**Selesai jika:** typecheck bersih, `bun run arch` OK. Lalu kerjakan 3.3 (verifikasi CLI).
Commit: `feat(backend): instance better-auth user dan admin`.

---

## 5. Tahap 4 — Domain & application: akun user, akses admin

### 5.1 Akun user

`domain/account/user-account.ts` (fungsi murni + test):

| Fungsi | Aturan |
|---|---|
| `normalizeEmail(email)` | trim + lowercase |
| `normalizePhone(phone)` | buang spasi dan `-`; awalan `0` dibiarkan |
| `isValidPhone(phone)` | setelah normalisasi cocok `^\+?[0-9]{8,15}$` |
| `isValidName(name)` | trim, panjang 2–255 |
| `isAcceptablePassword(pw)` | 8–128 karakter, minimal satu huruf **dan** satu angka |

`domain/account/user-account.repository.ts`:
`interface UserAccountRepository { isPhoneTaken(phone: string, exceptUserId?: string): Promise<boolean> }`
(implementasi Drizzle membaca `auth_users`).

`application/account/user-account.policy.ts` — **bukan** use case (dipanggil hook better-auth, bukan
controller; aksi auth dicatat oleh wrapper di §6.1):

- `validateSignUp(body: unknown)`: pastikan `name`, `email`, `password`, `phone` string valid →
  `BusinessRuleError` dengan pesan `"invalid name"`, `"invalid email"`, `"password must be 8-128 characters and contain letters and numbers"`, `"invalid phone"`;
  telepon sudah dipakai → `ConflictError("phone already exists")`. Return `{ name, email, phone }` ternormalisasi.
- `validateProfileUpdate(body, userId)`: hanya `name` dan `phone` yang boleh diubah (field lain → `BusinessRuleError("only name and phone can be updated")`); validasi sama.

### 5.2 Akses admin (domain)

`domain/access/`:

| File | Isi |
|---|---|
| `administrator.ts` | Tipe `Administrator { id, name, email, roleId, authUserId: string \| null, audit }`, `normalizeAdminEmail()` |
| `role.ts` | Tipe `Role { id, name, description, isSystem, permissionCodes: PermissionCode[] }`; `assertRoleEditable(role)` → `BusinessRuleError("system role cannot be modified")` kalau `isSystem` |
| `administrator.repository.ts` | `AdministratorRepository`: `findById`, `findByEmail`, `findActiveByAuthUserId` (join role → `{ ...admin, role: { id, name } }`), `list(query: { search?, roleId?, page, limit })`, `create(data, actor)`, `update(id, patch, actor)`, `softDelete(id, actor)`, `countByRoleId(roleId)` |
| `role.repository.ts` | `RoleRepository`: `findById`, `findByName`, `list`, `create`, `update`, `softDelete`, `replacePermissions(roleId, permissionIds, actor)` (soft delete yang dicabut, insert yang baru, biarkan yang tetap) |
| `permission.repository.ts` | `PermissionRepository`: `listAll()`, `findByCodes(codes)`, `insertMissing(entries, actor)`, `codesByRoleId(roleId)` |
| `admin-login.repository.ts` | `AdminLoginRepository` (01 §6.2 `AdminAuthRepository`): `createLogin({ name, email, passwordHash })` → authUserId, `updateProfile`, `updatePassword`, `deleteSessions`, `deleteLogin` |

Tambahkan kelima repository ke `Repositories` (port) dan `createRepositories()`, lalu hapus
`biome-ignore` di `unit-of-work.port.ts`.

`DrizzleAdminLoginRepository` **menyalin** isi 01 §6.2 (konstanta `CREDENTIAL_PROVIDER_ID = "credential"`
dan `CREDENTIAL_ISSUER = "local:credential"`, komentar alasannya), dengan id dari `Bun.randomUUIDv7()`.

### 5.3 Application service sesi admin

`application/access/admin-session.resolver.ts` — **bukan** use case (dipanggil di setiap request admin;
mencatatnya sebagai action akan membanjiri log):

```ts
/**
 * Siapa admin yang sedang login: sesi better-auth admin yang valid DAN
 * administrator aktif yang tertaut ke akun login itu (01 §5.2 getAdminSession).
 * Satu-satunya tempat aturan "siapa yang dianggap login sebagai admin".
 */
export class AdminSessionResolver {
  constructor(
    private readonly deps: {
      sessions: SessionReader<AdminAuthSession>;
      administrators: AdministratorRepository;
      permissions: PermissionRepository;
    },
  ) {}

  async resolve(headers: Headers): Promise<CurrentAdmin | null> {
    const session = await this.deps.sessions.read(headers);
    if (!session) return null;
    const admin = await this.deps.administrators.findActiveByAuthUserId(session.authUserId);
    if (!admin) return null;
    const permissions = await this.deps.permissions.codesByRoleId(admin.role.id);
    return { sessionId: session.sessionId, administrator: admin, permissions };
  }
}
```

### 5.4 Use case

Semua di `application/access/`. Nama action di kolom kedua.

| File | `name` | Input → Output | Aturan |
|---|---|---|---|
| `get-me.use-case.ts` | `access.me.get` | `{ current: CurrentAdmin }` → `MeDto` | - |
| `issue-csrf-token.use-case.ts` | `access.csrf.issue` | `{ sessionId }` → `{ csrfToken }` | pakai `CsrfTokens.issue` |
| `sync-permissions.use-case.ts` | `access.permission.sync` | `void` → `{ inserted: number }` | Insert kode di `ALL_PERMISSION_CODES` yang belum ada. **Tidak** menghapus. Actor `system` |
| `list-permissions.use-case.ts` | `access.permission.list` | `PageQuery` → `Paginated<PermissionDto>` | urut `code` |
| `list-roles.use-case.ts`, `get-role.use-case.ts` | `access.role.list` / `.get` | | `get` tidak ada → `NotFoundError("role not found")` |
| `create-role.use-case.ts` | `access.role.create` | `{ name, description?, permissions: PermissionCode[] }` → `RoleDto` | nama duplikat (case-insensitive) → `ConflictError("role name already exists")`; kode tidak dikenal → `BusinessRuleError("unknown permission: <code>")`. Role + permission dalam **satu UnitOfWork** |
| `update-role.use-case.ts` | `access.role.update` | `{ id, name?, description?, permissions? }` | `assertRoleEditable`; aturan duplikat sama |
| `delete-role.use-case.ts` | `access.role.delete` | `{ id }` → `{ id }` | `assertRoleEditable`; dipakai admin aktif → `ConflictError("role is in use")`; soft delete role + `role_permissions`-nya dalam satu UoW |
| `list-administrators.use-case.ts`, `get-administrator.use-case.ts` | `access.administrator.list` / `.get` | | search di name/email (`ilike`) |
| `create-administrator.use-case.ts` | `access.administrator.create` | `{ name, email, password, roleId }` | Lihat contoh 5.5 |
| `update-administrator.use-case.ts` | `access.administrator.update` | `{ id, name?, email?, password?, roleId? }` | 01 §6.4 `updateAdministrator` tanpa cabang "admin lama tanpa login" (kalau `authUserId` null → `BusinessRuleError("administrator has no login")`). Ganti password → `deleteSessions` |
| `delete-administrator.use-case.ts` | `access.administrator.delete` | `{ id }` → `{ id }` | `id === ctx.actor.id` (actor admin) → `BusinessRuleError("cannot delete your own account")`; soft delete + `deleteLogin` dalam satu UoW |

### 5.5 Contoh lengkap: `CreateAdministratorUseCase`

```ts
export class CreateAdministratorUseCase implements UseCase<CreateAdministratorInput, AdministratorDto> {
  readonly name = "access.administrator.create";

  constructor(
    private readonly deps: {
      administrators: AdministratorRepository;
      roles: RoleRepository;
      hasher: PasswordHasher;
      uow: UnitOfWork;
    },
  ) {}

  async execute(input: CreateAdministratorInput, ctx: ActionContext): Promise<AdministratorDto> {
    const email = normalizeAdminEmail(input.email);
    if (await this.deps.administrators.findByEmail(email)) {
      throw new ConflictError("email already exists");
    }
    const role = await this.deps.roles.findById(input.roleId);
    if (!role) throw new NotFoundError("role not found");

    // Hash di luar transaksi: argon2 sengaja lambat, jangan menahan koneksi DB (01 §6.4).
    const passwordHash = await this.deps.hasher.hash(input.password);

    const created = await this.deps.uow.run(async (repos) => {
      const authUserId = await repos.adminLogins.createLogin({ name: input.name, email, passwordHash });
      return repos.administrators.create({ name: input.name, email, roleId: role.id, authUserId }, ctx.actor);
    });
    return toAdministratorDto(created, role);
  }
}
```

`toAdministratorDto` adalah fungsi di `application/access/access.mappers.ts` (DTO dari `@khena/shared`).

### 5.6 DTO `packages/shared/src/dto/access.ts`

```ts
import type { PermissionCode } from "../permissions";

export interface RoleRefDto {
  id: string;
  name: string;
}

export interface AuditDto {
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface MeDto {
  id: string; // administrators.id
  name: string;
  email: string;
  role: RoleRefDto;
  permissions: PermissionCode[];
}

export interface AdministratorDto extends AuditDto {
  id: string;
  name: string;
  email: string;
  role: RoleRefDto;
}

export interface RoleDto extends AuditDto {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: PermissionCode[];
}

export interface PermissionDto {
  code: PermissionCode;
  module: string;
  action: string;
}

export interface CsrfTokenDto {
  csrfToken: string;
}
```

`AuditDto` dipakai ulang oleh DTO admin di instruksi 05–06. Ekspor dari `dto/index.ts`.

### 5.7 Unit test wajib

Semua use case di 5.4 (jalur sukses + setiap `throw`), `AdminSessionResolver` (tanpa sesi, sesi tanpa admin
aktif, sukses), `UserAccountPolicy` (setiap pesan error, normalisasi), fungsi domain di 5.1, `assertRoleEditable`,
`HmacCsrfTokens` (token valid, token sesi lain ditolak, token rusak ditolak). Fake baru:
`InMemoryAdministratorRepository`, `InMemoryRoleRepository`, `InMemoryPermissionRepository`,
`InMemoryAdminLoginRepository`, `FakePasswordHasher` (`hash(p) = "hashed:" + p`), `FakeSessionReader<T>`,
`FakeCsrfTokens`.

**Selesai jika:** `bun run verify` hijau. Commit: `feat(backend): domain dan use case akses admin serta akun user`.

---

## 6. Tahap 5 — Presentation: handler better-auth, guard, controller

### 6.1 `presentation/http/auth/better-auth.routes.ts`

Mendaftarkan dua handler better-auth **dan** mencatat aksi auth (00 §7: semua aksi dicatat):

```ts
/**
 * Handler better-auth USER (/api/auth/*) dan ADMIN (/api/admin/auth/*).
 * TIDAK memakai .mount() (fakta terverifikasi 01): .all() meneruskan Request
 * apa adanya, `parse: "none"` supaya body tidak dibaca Elysia lebih dulu.
 * Route spesifik GET /api/admin/auth/me dan /csrf (admin-auth.controller)
 * tetap menang atas wildcard ini.
 */
export const betterAuthRoutes = (c: Container) =>
  new Elysia({ name: "better-auth-routes" })
    .all("/auth/*", ({ request }) => handleAuth(c, "user", request), { parse: "none" })
    .all("/admin/auth/*", ({ request }) => handleAuth(c, "admin", request), { parse: "none" });
```

`handleAuth(c, scope, request)`:

1. `subPath` = path setelah basePath (mis. `/sign-in/email`).
2. Kalau `subPath` ∈ {`/sign-out`, `/change-password`, `/update-user`}: baca sesi lebih dulu
   (`c.auth.userSessions` atau `c.auth.adminResolver`) lalu `setRequestActor(...)`.
3. `response = await c.auth.<scope>Handler(request)`.
4. Kalau `subPath !== "/get-session"`, tulis log `type: "action"` dengan `action = "auth.<scope>.<subPath tanpa slash pertama, '/' dan '-' diganti '_'>"`
   (mis. `auth.admin.sign_in_email`), `outcome` dari `response.ok`, `errorCode` = field `code` dari
   `await response.clone().json()` kalau gagal (abaikan kalau bukan JSON), `entityId` = `user.id` dari body
   kalau sign-in/sign-up sukses. **Jangan** mencatat body selain field-field itu.
5. Kembalikan `response` apa adanya.

`/get-session` tidak dicatat sebagai action karena dipanggil sangat sering; request log tetap mencatatnya.

### 6.2 `presentation/http/plugins/admin-session.plugin.ts`

```ts
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const CSRF_COOKIE = "khena-admin.csrf";

export const adminSessionPlugin = (c: Container) =>
  new Elysia({ name: "admin-session" }).macro({
    /** Admin login + permission tertentu. CSRF otomatis untuk method yang mengubah data. */
    requirePermission: (code: PermissionCode) => ({
      async resolve({ request, cookie, status }) {
        const current = await c.auth.adminResolver.resolve(request.headers);
        if (!current) return status(401, errorBody("UNAUTHORIZED", "unauthorized"));
        if (!current.permissions.includes(code)) return status(403, errorBody("FORBIDDEN", "forbidden"));
        if (!SAFE_METHODS.has(request.method) && !csrfValid(c, request, cookie, current.sessionId)) {
          return status(403, errorBody("FORBIDDEN", "invalid csrf token"));
        }
        setRequestActor(request, { kind: "admin", id: current.administrator.id });
        return { currentAdmin: current };
      },
    }),
    /** Admin login tanpa permission khusus (/me, /csrf). Aturan CSRF sama. */
    requireAdmin: (_enabled: true) => ({
      async resolve({ request, cookie, status }) {
        /* sama seperti di atas, tanpa cek permission */
      },
    }),
  });
```

`csrfValid`: header `x-csrf-token` ada, sama persis dengan nilai cookie `khena-admin.csrf`, **dan**
`c.auth.csrf.verify(token, sessionId)` true. Logikanya sama dengan 01 §5.4.

> Kalau macro berbentuk fungsi `(code) => ({ resolve })` ditolak Elysia versi terpasang, cek
> `node_modules/elysia/dist/types.d.ts` untuk bentuk macro yang berlaku. Perilaku di atas tidak boleh berubah.

### 6.3 `presentation/http/plugins/user-session.plugin.ts`

Meniru `../khena-backend/src/auth/user-session.plugin.ts`:

- `requireUser: true` → tanpa sesi `401`; dengan sesi `setRequestActor(request, { kind: "user", id })`, return `{ user: UserSession }`.
- `optionalUser: true` → tidak pernah 401; return `{ user: UserSession | null }`, set actor kalau ada.

### 6.4 Controller

| File | Route | Guard |
|---|---|---|
| `modules/access/admin-auth.controller.ts` | `GET /admin/auth/me`, `GET /admin/auth/csrf` | `requireAdmin: true` |
| `modules/access/admin-administrator.controller.ts` | `GET /admin/administrators`, `GET /:id`, `POST`, `PATCH /:id`, `DELETE /:id` | `administrator.read/create/update/delete` |
| `modules/access/admin-role.controller.ts` | `GET /admin/roles`, `GET /:id`, `POST`, `PATCH /:id`, `DELETE /:id` | `role.*` |
| `modules/access/admin-permission.controller.ts` | `GET /admin/permissions` | `permission.read` |

`GET /admin/auth/csrf`: jalankan `IssueCsrfTokenUseCase`, set cookie `khena-admin.csrf`
(`httpOnly: true`, `sameSite: "lax"`, `secure: config.auth.cookieSecure`, `path: "/api/admin"`,
`maxAge` 14 hari), return `{ data: { csrfToken } }`.

Skema body:

| Endpoint | Body |
|---|---|
| `POST /admin/administrators` | `name` 2–255, `email` format email maks 320, `password` 8–128, `roleId` uuid |
| `PATCH /admin/administrators/:id` | semua opsional, minimal 1 field (`minProperties: 1`) |
| `POST /admin/roles` | `name` 2–100, `description?` maks 500, `permissions` array string unik (`uniqueItems: true`) |
| `PATCH /admin/roles/:id` | semua opsional, minimal 1 field |

List memakai `paginationQuery` + `search?` (maks 100). Semua route memakai `runAction` dan
`response: { 200: ..., ...errorResponses }` (`POST` → `201`).

### 6.5 Pasang di `app.ts` dan container

Urutan di `createApp` setelah plugin global:

```ts
    .use(betterAuthRoutes(container))
    .use(adminSessionPlugin(container))
    .use(userSessionPlugin(container))
    .use(healthController(container))
    .use(clientLogController(container))
    .use(adminAuthController(container))
    .use(adminAdministratorController(container))
    .use(adminRoleController(container))
    .use(adminPermissionController(container));
```

Container mendapat property baru:

```ts
auth: {
  userHandler: (request: Request) => Promise<Response>;
  adminHandler: (request: Request) => Promise<Response>;
  userSessions: SessionReader<UserSession>;
  adminResolver: AdminSessionResolver;
  csrf: CsrfTokens;
};
useCases.access: { getMe, issueCsrfToken, syncPermissions, listPermissions, listRoles, getRole, createRole,
                   updateRole, deleteRole, listAdministrators, getAdministrator, createAdministrator,
                   updateAdministrator, deleteAdministrator };
```

`startup()` menjalankan `syncPermissions` dengan actor `system` dan requestId `"startup"`.

### 6.6 Actor untuk `POST /api/logs`

Perbarui `client-log.controller.ts`: kalau `source === "webadmin"` dan `adminResolver.resolve()` berhasil →
actor `admin:<id>`; kalau `source === "webclient"` dan `userSessions.read()` berhasil → `user:<id>`;
selain itu tetap `anonymous`.

### 6.7 Test presentation wajib (`app.handle`)

Dengan test container (fake session reader & handler better-auth palsu yang mengembalikan `Response`):

- `GET /api/admin/auth/me` tanpa sesi → 401 envelope; dengan sesi → 200 `MeDto`.
- Route admin dengan permission yang tidak dimiliki → 403 `forbidden`.
- `POST`/`PATCH`/`DELETE` admin tanpa `X-CSRF-Token` → 403 `invalid csrf token`; header ≠ cookie → 403;
  token valid → lolos.
- `GET /api/auth/sign-in/email` diteruskan ke handler user; `/api/admin/auth/sign-in/email` ke handler admin;
  `/api/admin/auth/me` **tidak** diteruskan ke handler admin.
- Log action `auth.admin.sign_in_email` tercatat dengan `outcome` sesuai status response palsu.

**Selesai jika:** `bun run verify` hijau. Commit: `feat(backend): guard sesi, csrf, dan endpoint rbac`.

---

## 7. Tahap 6 — Seeder

`apps/backend/scripts/seed.ts` (di-commit). Idempoten: aman dijalankan berkali-kali.

```ts
/**
 *   bun run --cwd apps/backend seed            # data wajib
 *   bun run --cwd apps/backend seed --sample   # + data contoh katalog (instruksi 05)
 * Juga diekspor sebagai fungsi `seed()` untuk reset-test-db.ts.
 */
export async function seed(options: { sample: boolean }): Promise<void> { ... }
```

Langkah (semua dengan actor `system`, requestId `"seed"`, lewat use case dari container):

1. `syncPermissions`.
2. Role **Owner** (`isSystem: true`, deskripsi "Akses penuh") dengan **semua** permission. Kalau sudah ada,
   tambahkan permission yang belum dimiliki lewat repository (use case menolak mengubah role sistem;
   seeder boleh melewatinya **hanya** untuk role sistem dan wajib memberi komentar alasannya).
3. Administrator **Super Admin** `admin@khena.local` / `password123` dengan role Owner, lewat
   `createAdministrator`. Kalau email sudah ada, **jangan** ubah password-nya.
4. `--sample`: dikerjakan di instruksi 05.

Panggil `seed({ sample: true })` di akhir `scripts/reset-test-db.ts`.

**Selesai jika:** `bun run --cwd apps/backend seed` dua kali berturut-turut sukses tanpa duplikat, dan
`bun run --cwd apps/backend db:reset:test` sukses. Commit: `feat(backend): seeder role owner dan super admin`.

---

## 8. Tahap 7 — Dokumentasi backend

Buat `apps/backend/README.md` (bahasa Indonesia, kalimat pendek + tabel):

- Arsitektur (layer, aturan dependensi, pola modul dari 03 §6).
- Tabel ENV lengkap.
- Auth: tabel di bagian 0 instruksi ini, alur admin (diagram mermaid: sign-in → GET /csrf → request dengan
  cookie + `X-CSRF-Token` → sign-out), daftar permission, cara bootstrap admin (seeder).
- Format response & error (rujuk 00 §4).
- Logging: lokasi file, tiga jenis entri.

**Selesai jika:** README ada dan cocok dengan kode. Commit bersama tahap 8.

---

## 9. Tahap 8 — Checklist pengujian manual

Disesuaikan dari checklist 01 §11. Jalankan `bun run --cwd apps/backend dev` (pastikan tidak ada proses
Bun lama di port 5000: Bun berbagi port lewat `SO_REUSEPORT`).

```bash
BASE=http://localhost:5000/api
ADMIN_ORIGIN=http://localhost:5173
USER_ORIGIN=http://localhost:3000
JAR=~/khena-admin-a.txt        # cookie jar di LUAR repo
J=(-H "Origin: $ADMIN_ORIGIN" -H "Content-Type: application/json")

curl -i -c $JAR "${J[@]}" -d '{"email":"admin@khena.local","password":"password123"}' $BASE/admin/auth/sign-in/email
CSRF=$(curl -s -b $JAR -c $JAR $BASE/admin/auth/csrf | bun -e 'console.log(JSON.parse(await Bun.stdin.text()).data.csrfToken)')
curl -i -b $JAR "${J[@]}" -H "X-CSRF-Token: $CSRF" -d '{"name":"Staf","description":null,"permissions":["product.read"]}' $BASE/admin/roles
```

**Login & sesi admin**
- [ ] Sign-in password salah → `401 INVALID_EMAIL_OR_PASSWORD`
- [ ] Sign-in benar → `200`, `Set-Cookie` berisi `khena-admin.session_token`
- [ ] Sign-in email huruf besar (`ADMIN@khena.local`) → `200`
- [ ] Sign-in dengan `Origin: http://evil.test` → `403`
- [ ] `GET /admin/auth/me` dengan cookie → `200 { data: MeDto }`; tanpa cookie → `401` envelope
- [ ] `POST /admin/auth/sign-out` (dengan Origin) → `/me` menjadi `401`
- [ ] `POST /admin/auth/sign-up/email`, `/update-user`, `/list-sessions`, `/request-password-reset` → `404`
- [ ] `GET /api/tidak-ada` → `404` **envelope** (bukan 404 polos better-auth)

**CSRF & RBAC**
- [ ] `GET /admin/auth/csrf` tanpa sesi → `401`; dengan sesi → `{ data: { csrfToken } }` + cookie `khena-admin.csrf` httpOnly
- [ ] Mutasi tanpa `X-CSRF-Token` → `403 invalid csrf token`
- [ ] Token milik sesi lain (dua cookie jar A dan B, kirim cookie sesi A + header & cookie csrf milik B) → `403`
- [ ] Mutasi valid → sukses, `created_by`/`updated_by` di DB = `admin:<id>`
- [ ] Admin dengan role tanpa permission terkait → `403 forbidden`
- [ ] `PATCH`/`DELETE` role Owner → `400 system role cannot be modified`

**Manajemen administrator**
- [ ] `POST /admin/administrators` (email huruf campur) → `administrators` + `admin_auth_users` terbentuk, email lowercase, bisa login
- [ ] `PATCH` nama/email → `admin_auth_users` ikut berubah
- [ ] `PATCH` password saat admin itu sedang login → sesinya langsung `401`
- [ ] `DELETE` → sesinya `401`, `admin_auth_users` hilang, `administrators` soft delete (`deleted_by` terisi) dengan `auth_user_id` NULL
- [ ] Buat admin baru dengan email admin yang sudah dihapus → berhasil
- [ ] `DELETE` diri sendiri → `400 cannot delete your own account`

**Auth user**
- [ ] `POST /api/auth/sign-up/email` (Origin webclient) dengan `phone` → `200`, cookie `khena.session_token`
- [ ] Sign-up dengan telepon yang sama → `400`/`409` dengan pesan `phone already exists`
- [ ] Sign-up password tanpa angka → ditolak
- [ ] `POST /api/auth/request-password-reset` → `404`
- [ ] Login user **dan** admin di cookie jar yang sama → keduanya valid
- [ ] Cookie user **tidak** diterima di `/api/admin/auth/me` (→ `401`), cookie admin **tidak** diterima di `/api/auth/get-session` (→ `null`)

**Log**
- [ ] File log berisi `action` `auth.admin.sign_in_email` (success & failure), `access.role.create`, dan
      **tidak** berisi password, cookie, atau token
- [ ] `POST /api/logs` dengan cookie admin dan `source: "webadmin"` → entri `client` ber-actor `admin:<id>`

Terakhir: `bun run verify` hijau. Perbarui status 04 di `docs/instruksi/README.md`.
Commit: `docs(backend): readme auth dan rbac`.

---

## 10. Di Luar Scope (JANGAN dikerjakan)

- Reset password via email, verifikasi email, 2FA, login sosial (user maupun admin) → instruksi 09.
- Plugin `admin` milik better-auth (role/ban/impersonate). RBAC repo tetap dipakai.
- Endpoint kelola sesi sendiri (`list-sessions`, `revoke-session`).
- Tabel `customers` dan penautan user ↔ customer → instruksi 09.
- Mengubah format response native better-auth.
