# @khena/backend

API Khena. Bun + Elysia + Drizzle (PostgreSQL) + better-auth. Port dev `5000`, port e2e `5100`.

Aturan lengkap ada di [`docs/instruksi/00-aturan-global.md`](../../docs/instruksi/00-aturan-global.md).
Dokumen ini ringkasan untuk menjalankan dan memahami backend.

## Menjalankan

```bash
bun run db:up                                  # dari root: PostgreSQL + MinIO
cp .env.example .env                           # lalu isi 3 secret (lihat bagian ENV)
bun run --cwd apps/backend db:migrate
bun run --cwd apps/backend seed                # permission, role Owner, admin@khena.local
bun run --cwd apps/backend dev
```

| Script | Fungsi |
|---|---|
| `dev` / `start` | Server dengan / tanpa watch |
| `test` | Unit test (`bun test`, tanpa DB) |
| `test:integration` | Integration test (`*.int.test.ts`, DB `khena_test`). Jalankan `db:reset:test` dulu |
| `db:generate --name <nama>` / `db:migrate` | Migrasi Drizzle (hanya DB lokal) |
| `db:reset:test` | Drop + migrate + seed DB `khena_test` |
| `seed` | Seeder idempoten. `--sample` menambah data contoh katalog |

## Arsitektur

Empat layer. Nama folder dipakai pemeriksa otomatis (`bun run arch`).

| Layer | Isi | Boleh import |
|---|---|---|
| `domain/` | Entitas, aturan murni, error, interface repository | `domain`, `@khena/shared` |
| `application/` | Use case, port (interface dunia luar), DTO mapper | `domain`, `application`, `@khena/shared` |
| `infrastructure/` | Drizzle, better-auth, pino, hasher, config | `domain`, `application`, paket npm |
| `presentation/` | Controller Elysia, plugin, guard | `domain`, `application`, `container.ts` |
| `container.ts` | Composition root: satu-satunya tempat adapter dibuat | semua |

Use case tidak tahu HTTP: input objek biasa, error berupa `DomainError`. Controller selalu memanggil
use case lewat `runAction` (kecuali `POST /api/logs`).

Urutan menambah fitur (03 §6): DTO shared → domain → schema DB → repository Drizzle → use case + fake
+ unit test → controller + mapper → container + test container → verifikasi.

## ENV

Dibaca hanya di `src/infrastructure/config/env.ts`. Server menolak start kalau ada yang salah.
`.env.test` (di-commit, nilai dummy) harus lengkap karena menggantikan `.env`, bukan menggabungkan.

| Variabel | Contoh | Keterangan |
|---|---|---|
| `NODE_ENV` | `development` | `development` / `test` / `production`. Mode `test` wajib memakai DB `khena_test` |
| `PORT` | `5000` | e2e: `5100` |
| `LOG_LEVEL` | `info` | `silent` / `debug` / `info`. Production tidak boleh `silent` |
| `LOG_DIR` | `./logs` | Folder log harian |
| `TRUST_PROXY` | `false` | `true` di belakang reverse proxy (IP dari `X-Forwarded-For`) |
| `DATABASE_URL` | `postgres://khena:khena@localhost:5433/khena` | |
| `APP_PUBLIC_URL` | `http://localhost:3000` | Origin webclient (CORS + trustedOrigins user) |
| `ADMIN_APP_URL` | `http://localhost:5173` | Origin webadmin (CORS + trustedOrigins admin) |
| `BETTER_AUTH_URL` | `http://localhost:5000` | Base URL server ini |
| `BETTER_AUTH_SECRET` | (acak) | Secret auth user, min. 32 karakter |
| `ADMIN_BETTER_AUTH_SECRET` | (acak) | Secret auth admin, min. 32 karakter |
| `CSRF_SECRET` | (acak) | Secret HMAC token CSRF, min. 32 karakter |
| `COOKIE_SECURE` | `false` | `true` di production (HTTPS) |
| `S3_ENDPOINT` | `http://localhost:9010` | Endpoint S3-compatible (MinIO / R2 / AWS S3) |
| `S3_REGION` | `us-east-1` | |
| `S3_BUCKET` | `khena-media` | e2e/test: `khena-media-test` |
| `SHIPPING_PROVIDER` | `biteship` | `biteship` / `fake`. `fake` ditolak di production |
| `BITESHIP_API_KEY` | | Wajib kalau `SHIPPING_PROVIDER=biteship` |
| `BITESHIP_BASE_URL` | `https://api.biteship.com` | |
| `SHIPPING_ORIGIN_POSTAL_CODE` | `40111` | Kode pos gudang asal, 5 digit. **Konfirmasi ke owner** (40111 hanya placeholder) |
| `PAYMENT_PROVIDER` | `midtrans` | `midtrans` / `fake`. `fake` ditolak di production |
| `MIDTRANS_SERVER_KEY` | | **Selalu wajib** (signature webhook, juga untuk provider fake) |
| `MIDTRANS_IS_PRODUCTION` | `false` | Sandbox / production Snap |
| `MIDTRANS_FINISH_REDIRECT_URL` | `http://localhost:3000/checkout/selesai` | `callbacks.finish` Snap |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | `minioadmin` | Kredensial dev lokal |
| `MEDIA_PUBLIC_BASE_URL` | `http://localhost:9010/khena-media` | Base URL publik file, tanpa trailing slash |

Ketiga secret **harus berbeda** satu sama lain. Buat dengan:
`bun -e 'console.log(require("node:crypto").randomBytes(32).toString("base64"))'`

## Auth

Dua sistem better-auth yang terpisah penuh. **Tidak ada JWT.**

| | User (webclient) | Admin (webadmin) |
|---|---|---|
| Factory | `infrastructure/auth/user-auth.ts` | `infrastructure/auth/admin-auth.ts` |
| Base path | `/api/auth` | `/api/admin/auth` |
| Cookie sesi | `khena.session_token` | `khena-admin.session_token` |
| Tabel | `auth_*` | `admin_auth_*` |
| Umur sesi | 7 hari | 14 hari |
| Daftar mandiri | Ya | Tidak (dibuat admin lain) |
| Otorisasi | Login / tidak | RBAC + CSRF |
| Endpoint better-auth yang dibuka | `sign-up/email`, `sign-in/email`, `sign-out`, `get-session`, `update-user`, `change-password` | `sign-in/email`, `sign-out`, `get-session`, `change-password` |

- Endpoint lain dijawab **404** lewat whitelist di `hooks.before` (bukan `disabledPaths`).
- Handler dipasang dengan `.all("/auth/*", ..., { parse: "none" })`, **bukan** `.mount()`.
- Response `/api/auth/*` dan `/api/admin/auth/*` memakai format native better-auth (pengecualian
  envelope), kecuali `GET /api/admin/auth/me` dan `/csrf`.
- Email disimpan lowercase. Password admin di-hash `Bun.password` (argon2id) lewat port `PasswordHasher`.
- Akun user wajib punya `phone` (unik, dinormalisasi). Aturannya di `UserAccountPolicy`.
- Reset password dan verifikasi email belum ada (instruksi 09).

### Alur admin

```mermaid
sequenceDiagram
  participant W as webadmin
  participant B as backend
  W->>B: POST /api/admin/auth/sign-in/email
  B-->>W: Set-Cookie khena-admin.session_token (httpOnly)
  W->>B: GET /api/admin/auth/csrf (cookie sesi)
  B-->>W: { data: { csrfToken } } + Set-Cookie khena-admin.csrf (httpOnly)
  W->>B: POST/PATCH/DELETE + cookie + header X-CSRF-Token
  B-->>W: 2xx, atau 403 "invalid csrf token"
  W->>B: POST /api/admin/auth/sign-out
```

CSRF memakai *signed double submit* yang terikat ke id sesi admin. Header `X-CSRF-Token` harus sama
dengan cookie `khena-admin.csrf` **dan** valid untuk sesi yang sedang login. Pemeriksaan CSRF **otomatis**
di guard `requirePermission` / `requireAdmin` untuk method selain GET/HEAD/OPTIONS. Request ber-cookie
tanpa header `Origin` ditolak better-auth (`403`), jadi saat uji `curl` selalu kirim `-H "Origin: ..."`.

### Guard

| Guard | Pakai | Hasil |
|---|---|---|
| `requirePermission: "<kode>"` | route admin | 401 tanpa sesi, 403 tanpa permission, 403 CSRF tidak valid. Actor = `admin:<administrators.id>` |
| `requireAdmin: true` | `/me`, `/csrf` | Sama, tanpa cek permission |
| `requireUser: true` | route user yang butuh login | 401 tanpa sesi. Actor = `user:<id>` |
| `optionalUser: true` | route yang boleh guest | `user` bisa `null` |

### Endpoint milik repo

| Method | Path | Permission |
|---|---|---|
| GET | `/api/admin/auth/me` | login admin |
| GET | `/api/admin/auth/csrf` | login admin |
| GET / POST | `/api/admin/administrators` | `administrator.read` / `.create` |
| GET / PATCH / DELETE | `/api/admin/administrators/:id` | `administrator.read` / `.update` / `.delete` |
| GET / POST | `/api/admin/roles` | `role.read` / `.create` |
| GET / PATCH / DELETE | `/api/admin/roles/:id` | `role.read` / `.update` / `.delete` |
| GET | `/api/admin/permissions` | `permission.read` |
| GET | `/api/health` | publik |
| POST | `/api/logs` | publik (rate limit per IP) |

### Permission

Sumber kebenaran: `packages/shared/src/permissions.ts`. Disinkronkan ke tabel `permissions` setiap
backend start (hanya menambah, tidak menghapus).

| Modul | Aksi |
|---|---|
| `category`, `color`, `product`, `role`, `administrator` | `create`, `read`, `update`, `delete` |
| `stock` | `create`, `read` |
| `order` | `read`, `update` |
| `permission` | `read` |

### Bootstrap admin pertama

`bun run --cwd apps/backend seed` membuat role **Owner** (sistem, tidak bisa diubah/dihapus lewat API,
selalu berisi semua permission) dan administrator `admin@khena.local` / `password123`. Ganti password
itu setelah login pertama. Seeder tidak mengubah admin yang sudah ada.

Menghapus administrator = soft delete baris `administrators` + hard delete akun login (sesinya mati).
Mengganti password admin lain memutus semua sesinya. Admin tidak bisa menghapus dirinya sendiri.

## Format response

Semua endpoint memakai envelope (rincian di 00 §4).

```json
{ "data": { "id": "..." } }
{ "data": [], "meta": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 } }
{ "error": { "code": "NOT_FOUND", "message": "role not found", "details": null } }
```

Client membedakan error lewat `error.code`: `VALIDATION_ERROR` 422, `BAD_REQUEST` 400, `UNAUTHORIZED` 401,
`FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `PAYLOAD_TOO_LARGE` 413, `UNSUPPORTED_MEDIA_TYPE` 415,
`RATE_LIMITED` 429, `SHIPPING_ERROR` / `PAYMENT_ERROR` 502, `INTERNAL_ERROR` 500.
Endpoint list menerima `page` (default 1) dan `limit` (default 20, maks 100).

## Database

- Semua tabel domain punya kolom audit (`created_*`, `updated_*`, `deleted_*`) dan **soft delete**.
  Pengecualian: tabel `auth_*` dan `admin_auth_*` milik better-auth.
- Actor audit berformat `admin:<id>`, `user:<id>`, `guest:<email>`, `system`, `midtrans`.
- Kolom `issuer` pada tabel account hanya ada di better-auth 1.7.0–1.7.2. Versi terpasang tidak
  menulisnya, jadi sudah dibuang (migrasi `0001`).
- Verifikasi schema better-auth setelah upgrade:
  `bunx auth@latest generate --config scripts/auth-cli/admin-auth.cli.ts --output <file sementara>`
  (dan `user-auth.cli.ts`), lalu bandingkan dengan `infrastructure/db/schema/auth-*.ts`.

## Logging

pino ke file `apps/backend/logs/app.<yyyy-MM-dd>.<n>.log` (JSON per baris, 30 file) dan stdout.
Tiga jenis entri (`type`):

| `type` | Ditulis oleh | Isi |
|---|---|---|
| `request` | plugin request logger | `requestId`, `method`, `path` (tanpa query), `status`, `durationMs`, `actor` |
| `action` | `runAction` dan wrapper better-auth | `action`, `actor`, `outcome`, `durationMs`, `errorCode?`, `entityId?` |
| `client` | `POST /api/logs` | event dari webclient/webadmin; actor dari cookie sesi sesuai `source` |

Action auth bernama `auth.<user|admin>.<endpoint>`, mis. `auth.admin.sign_in_email`. `/get-session` tidak
dicatat sebagai action. Password, token, cookie, dan isi body **tidak pernah** dicatat.

## Katalog

```mermaid
erDiagram
  categories ||--o{ products : memiliki
  products ||--|{ product_variants : varian
  colors |o--o{ product_variants : warna
  products ||--o{ product_images : galeri
  product_variants |o--o{ product_images : "gambar varian (opsional)"
  product_variants ||--o{ stock_movements : ledger
```

Kategori → produk → varian (SKU, harga, warna) + gambar + stok. Semua tabel punya kolom audit dan soft delete.

| Aturan | Isi |
|---|---|
| Slug | Kategori dan produk: huruf kecil, angka, tanda hubung, maks 120. Kosong → dari nama |
| Unik | Slug, base SKU, SKU varian, nama warna, nama kategori-slug. Unik **parsial** (yang di-soft delete boleh dipakai lagi) |
| Base SKU | `^[A-Z0-9]+(-[A-Z0-9]+)*$`, maks 40. Tidak bisa diubah setelah produk punya varian |
| SKU varian | Harus diawali `<baseSku>-`, maks 64. **Tidak bisa diubah** (kirim `sku` ke PATCH → 422) |
| Harga | Rupiah bulat 1..1.000.000.000. `compareAtPrice` (harga coret) kosong atau > harga |
| Berat | Gram, integer 1..1.000.000 |
| Produk `published` | Wajib punya ≥ 1 varian `visible`. Berlaku saat publish, menyembunyikan, dan menghapus varian |
| Hapus | Kategori yang punya produk aktif dan warna yang dipakai varian aktif ditolak (409). Hapus produk = soft delete produk + varian + gambar dalam satu transaksi |

Endpoint admin (semua butuh login + permission, mutasi butuh CSRF):

| Path | Permission |
|---|---|
| `GET/POST /admin/categories`, `GET/PATCH/DELETE /admin/categories/:id` | `category.*` |
| `GET/POST /admin/colors`, `GET/PATCH/DELETE /admin/colors/:id` | `color.*` |
| `GET/POST /admin/products`, `GET/PATCH/DELETE /admin/products/:id` | `product.*` |
| `POST /admin/products/:id/variants` | `product.update` |
| `PATCH/DELETE /admin/variants/:id` | `product.update` |
| `POST /admin/variants/:id/stock-adjustments` | `stock.create` |
| `GET /admin/variants/:id/stock-movements` | `stock.read` |
| `POST /admin/products/:id/images` (multipart), `PATCH/DELETE /admin/product-images/:id` | `product.update` |

Endpoint publik (tanpa login, tanpa kolom audit/data internal):

| Path | Isi |
|---|---|
| `GET /api/categories` | Kategori `published` |
| `GET /api/products` | `search`, `category` (slug), `sort` (`newest` default, `price_asc`, `price_desc`, `name`), `page`, `limit` (default **12**, maks 48) |
| `GET /api/products/:slug` | Detail. 404 kalau tidak tayang |

Produk tayang kalau: produk `published`, kategori `published`, dan punya ≥ 1 varian `visible` aktif.
Harga di daftar = varian visible termurah. `inStock` = ada varian visible dengan stok > 0.

## Stok (ledger)

Stok **bukan** kolom: stok varian = `SUM(quantity)` di `stock_movements` (append-only, tidak pernah di-update
atau dihapus; koreksi = baris baru berlawanan). Alasan (`reason`): `initial`, `adjustment`, `order`, `order_cancel`.

- Stok awal varian ditulis sebagai baris `initial` dalam transaksi yang sama dengan pembuatan varian.
- Penyesuaian manual (`stock.adjust`): integer ≠ 0, |q| ≤ 100.000, catatan 3–500 karakter, saldo tidak boleh negatif.
- Penyesuaian dan checkout memakai `SELECT ... FOR UPDATE` berurut id (`VariantRepository.lockForUpdate`) di dalam
  transaksi, supaya dua permintaan bersamaan tidak membuat stok negatif.
- Riwayat (`stock-movements`) urut kronologis dengan `balanceAfter` (window function atas seluruh riwayat).

## Upload gambar

- `multipart/form-data`, field `files` (1–10), `variantId?`, `altText?`. CSRF tetap wajib.
- Maks **5 MB** per file. Hanya `image/jpeg`, `image/png`, `image/webp`, dideteksi dari **isi** file
  (`file-type`), bukan dari nama atau `Content-Type` client. File `.txt` bernama `.png` → 415.
- Semua file divalidasi dulu; baru di-upload. Key objek: `products/<productId>/<uuid-v7>.<ext>`.
- Kalau penyimpanan baris gagal, objek yang sudah ter-upload dihapus (best effort).
- Hapus gambar = soft delete baris. **Objek di storage tidak dihapus** (jejak audit).
- Storage: `Bun.S3Client` (path-style), kompatibel S3, Cloudflare R2, dan MinIO.

## Checkout, pembayaran, dan order

```mermaid
sequenceDiagram
  participant W as Webclient
  participant S as Backend
  participant B as Biteship
  participant DB as Postgres
  participant M as Midtrans
  W->>S: POST /api/checkout (keranjang dari localStorage)
  S->>DB: validasi SKU + cek stok (tanpa lock)
  S->>B: tarif termurah
  S->>DB: TRANSAKSI: lock varian, cek stok ulang, nomor invoice, order + item, stok −
  S->>M: buat transaksi Snap
  S-->>W: 201 { invoiceNumber, redirectUrl, trackingToken }
  M->>S: POST /api/payments/midtrans/notification
  S->>DB: TRANSAKSI: lock order, paid / batal + stok kembali
```

| Hal | Aturan |
|---|---|
| Endpoint publik | `POST /api/checkout/shipping-cost` (30/mnt/IP), `POST /api/checkout` (10/mnt/IP, guest boleh), `GET /api/orders/track/:invoice?token=`, `GET /api/me/orders[/:invoice]` (login), `POST /api/payments/midtrans/notification` |
| Endpoint admin | `GET /api/admin/orders[/:id]` (`order.read`), `PATCH /api/admin/orders/:id/status` (`order.update`) |
| Invoice | `WEB-YYYYMM-NNNN`, reset per bulan (UTC), upsert atomik di `invoice_sequences` |
| Stok | Dipotong saat checkout (ledger `order`). Dikembalikan saat batal/expire/gagal (`order_cancel`), sekali saja |
| Layanan luar | Biteship dan Midtrans dipanggil **di luar** transaksi DB. Gagal membuat pembayaran → order `cancelled` + stok kembali + 502 |
| Ongkir | Tarif termurah dari `jne,jnt,sicepat`. Stok tidak diperiksa saat quote |
| Webhook | Signature `sha512(order_id + status_code + gross_amount + server_key)` (timing-safe). Salah → 403. Lock baris order → idempoten. Jumlah harus sama dengan total |
| Token pelacakan | Dikirim sekali (plaintext) saat checkout; DB hanya menyimpan hash sha256. Salah token = invoice tidak ada (404 sama) |
| Status order | `pending → processing → shipped → completed`, `cancelled` dari tiga status pertama. Order belum `paid` hanya boleh dibatalkan; `shipped` wajib nomor resi |
| Batalkan order paid | Diizinkan, log `warn` "manual refund required". Transaksi Midtrans tidak dibatalkan otomatis |
| Provider `fake` | Tarif: `15.000 + ceil(gram/1000) × 2.000`; kode pos `99999` gagal. Pembayaran: jumlah `13131313` gagal |

Menyimulasikan webhook (provider fake): hitung `sha512(invoice + "200" + "<total>.00" + "test-server-key")` lalu `POST` ke
`/api/payments/midtrans/notification` dengan `transaction_status: "settlement"` atau `"expire"`.

## Testing

| Jenis | Perintah | Cakupan |
|---|---|---|
| Unit | `bun run --cwd apps/backend test` | Domain, use case (fake in-memory), HTTP (`app.handle`). Tanpa DB/jaringan |
| Integration | `bun run --cwd apps/backend db:reset:test` lalu `test:integration` | Repository dan query SQL terhadap DB `khena_test` (partial unique, ledger, transaksi/rollback, query publik) |

Catatan dari pengalaman: fake in-memory tidak menangkap perilaku driver/SQL (mis. `bigint` dikembalikan `pg` sebagai
string, Drizzle membuang kualifikasi tabel di query satu-tabel). Query baru yang memakai agregat atau subquery wajib
punya integration test.

## Catatan Elysia

- `t.UnionEnum` memberi `default` = nilai pertama. Pakai helper `literalUnion()` (di `schemas/common.ts`) supaya field
  opsional yang tidak dikirim tidak terisi diam-diam.
- Properti ekstra di body dibuang diam-diam (`normalize`). Untuk melarang field tertentu pakai `t.Never()`.
- `parse: "json"` tetap mem-parse `text/plain`; `POST /api/logs` memberi guard `Content-Type` sendiri.
