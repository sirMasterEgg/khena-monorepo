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
| `dev` | Server dari source dengan watch |
| `build` | Compile ke satu binary `dist/khena-backend` (`.exe` di Windows) untuk OS mesin yang menjalankan build |
| `start` | Menjalankan binary hasil `build`; jalankan `build` dulu |
| `start:e2e` | Server dari source dengan `.env.test` (dipakai Playwright) |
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
| `COOKIE_SAME_SITE` | `lax` | `lax` / `none`. `none` hanya untuk testing lintas situs, wajib `COOKIE_SECURE=true` |
| `S3_ENDPOINT` | `http://localhost:9010` | Endpoint S3-compatible (MinIO / R2 / AWS S3) |
| `S3_REGION` | `us-east-1` | |
| `S3_BUCKET` | `khena-media` | e2e/test: `khena-media-test` |
| `S3_PRIVATE_BUCKET` | `khena-private` | Bucket **tanpa akses publik** untuk CV dan lampiran pesan (K67). Harus berbeda dari `S3_BUCKET`. e2e/test: `khena-private-test` |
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
| `MAILER_DRIVER` | `console` | `console` / `outbox` / `resend` / `mailtrap`, lihat [Email](#email). Production wajib diisi |
| `MAIL_FROM` | `Khena <no-reply@khena.local>` | Header From: `Nama <alamat>` atau alamat saja |
| `MAIL_OUTBOX_DIR` | `./.mail-outbox` | Folder driver `outbox` |
| `RESEND_API_KEY` | | Wajib kalau driver `resend` |
| `MAILTRAP_API_TOKEN` | | Wajib kalau driver `mailtrap` |
| `MAILTRAP_MODE` | `sending` | `sending` / `sandbox` (inbox Email Testing) |
| `MAILTRAP_INBOX_ID` | | Wajib kalau `MAILTRAP_MODE=sandbox` |
| `MAIL_TIMEOUT_MS` | `10000` | Batas waktu satu request ke penyedia email |
| `TURNSTILE_SECRET_KEY` | kunci uji Cloudflare | Secret widget Cloudflare Turnstile. Production wajib kunci asli; kunci uji ditolak |
| `TURNSTILE_TIMEOUT_MS` | `5000` | Batas waktu satu verifikasi captcha ke Cloudflare |

Ketiga secret **harus berbeda** satu sama lain. Buat dengan:
`bun -e 'console.log(require("node:crypto").randomBytes(32).toString("base64"))'`

## Email

Semua email keluar lewat port `Mailer`. Satu driver aktif per proses (`MAILER_DRIVER`), tanpa failover
otomatis. Adapter memakai `fetch` langsung, tanpa SDK.

| `MAILER_DRIVER` | Perilaku | Boleh di `NODE_ENV` | Kunci | Default |
|---|---|---|---|---|
| `console` | Cetak email (termasuk tautan reset) ke terminal; tidak masuk file log | `development` | - | `development` |
| `outbox` | Satu file JSON per email di `MAIL_OUTBOX_DIR` (dibaca e2e) | `development`, `test` | - | `test` |
| `resend` | Resend HTTP API (utama) | semua | `RESEND_API_KEY` | - |
| `mailtrap` | Mailtrap API (alternatif) | semua | `MAILTRAP_API_TOKEN` | - |

- Production **wajib** mengisi `resend` atau `mailtrap`. Domain di `MAIL_FROM` harus sudah diverifikasi di
  penyedia yang dipakai.
- Pindah ke Mailtrap: ganti `MAILER_DRIVER=mailtrap`, isi `MAILTRAP_API_TOKEN`, lalu restart. Untuk mencoba
  tanpa mengirim ke penerima, tambahkan `MAILTRAP_MODE=sandbox` dan `MAILTRAP_INBOX_ID`.
- Pengiriman tidak ditunggu oleh request. Kalau gagal, log berisi `event: "mail.send_failed"` (penyedia dan
  status HTTP saja, tanpa alamat, subjek, atau tautan); tidak ada retry.

## Captcha

Form publik dilindungi Cloudflare Turnstile lewat port `CaptchaVerifier` (K62-K66, instruksi 29). Client mengirim token
sekali pakai di header `X-Captcha-Response`; backend memeriksanya ke Cloudflare **sebelum** request diproses.

| Endpoint | Diperiksa di |
|---|---|
| `POST /api/inquiries`, `/api/careers/apply`, `/api/leads`, `/api/newsletter/subscribe` | `admitPublicForm` (setelah rate limit) |
| `POST /api/checkout` | `checkout.controller.ts` (setelah rate limit) |
| `POST /api/auth/sign-in/email`, `/sign-up/email`, `/request-password-reset` | `hooks.before` di `user-auth.ts` |
| `POST /api/admin/auth/sign-in/email` | `hooks.before` di `admin-auth.ts` |

- Token kosong, kedaluwarsa, atau ditolak: 403 `CAPTCHA_FAILED`. Cloudflare tidak terjangkau atau secret salah: 503
  `CAPTCHA_UNAVAILABLE` dan log `event: "captcha.unavailable"` (tanpa token dan secret). Request **tetap ditolak** (K64).
- Development, test, dan e2e memakai kunci uji Cloudflare yang menerima token apa pun. Untuk `curl` lokal, tambahkan
  `-H "X-Captcha-Response: uji"`. Production menolak kunci uji saat start.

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
| Endpoint better-auth yang dibuka | `sign-up/email`, `sign-in/email`, `sign-out`, `get-session`, `update-user`, `change-password`, `request-password-reset`, `reset-password` | `sign-in/email`, `sign-out`, `get-session`, `change-password` |

- Endpoint lain dijawab **404** lewat whitelist di `hooks.before` (bukan `disabledPaths`).
- Handler dipasang dengan `.all("/auth/*", ..., { parse: "none" })`, **bukan** `.mount()`.
- Response `/api/auth/*` dan `/api/admin/auth/*` memakai format native better-auth (pengecualian
  envelope), kecuali `GET /api/admin/auth/me` dan `/csrf`.
- Email disimpan lowercase. Password admin di-hash `Bun.password` (argon2id) lewat port `PasswordHasher`.
- Akun user wajib punya `phone` (unik, dinormalisasi). Aturannya di `UserAccountPolicy`.
- Password baru (sign-up, reset, ganti password) wajib 8-128 karakter berisi huruf dan angka.
- Reset password user lewat email (driver di bagian [Email](#email)). Verifikasi email belum ada (instruksi 09).

### Alur admin

```mermaid
sequenceDiagram
  participant W as webadmin
  participant B as backend
  W->>B: POST /api/admin/auth/sign-in/email + header X-Captcha-Response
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
`RATE_LIMITED` 429, `CAPTCHA_FAILED` 403, `CAPTCHA_UNAVAILABLE` 503, `SHIPPING_ERROR` / `PAYMENT_ERROR` 502, `INTERNAL_ERROR` 500.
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
  room_types ||--o{ categories : memiliki
  categories ||--o{ products : memiliki
  products ||--|{ product_variants : varian
  finishes |o--o{ colors : finish
  colors |o--o{ product_variants : warna
  products ||--o{ product_images : galeri
  products ||--o{ product_media : showcase
  products ||--o{ product_care_instructions : perawatan
  care_instructions ||--o{ product_care_instructions : dipakai
  collections ||--o{ collection_items : isi
  product_variants ||--o{ collection_items : anggota
  product_variants ||--o{ stock_movements : ledger
  media |o--o{ product_images : "media library"
```

Room type → kategori → produk → varian (SKU, harga, warna) + gambar + showcase + care instruction + stok.
Semua tabel punya kolom audit dan soft delete.

| Aturan | Isi |
|---|---|
| Slug | Kategori, room type, dan produk: huruf kecil, angka, tanda hubung, maks 120. Kosong → dari nama |
| Unik | Slug, base SKU, SKU varian, nama warna, nama finish. Unik **parsial** (yang di-soft delete boleh dipakai lagi) |
| Base SKU | `^[A-Z0-9]+(-[A-Z0-9]+)*$`, maks 40. Tidak bisa diubah setelah produk punya varian |
| SKU varian | Harus diawali `<baseSku>-`, maks 64. Tidak bisa diubah lewat `PATCH /admin/variants/:id` |
| Harga | Rupiah bulat 1..1.000.000.000. `price` = harga bayar. Klien mengirim `discountPercent` (0..99), **bukan** harga coret: `compareAtPrice` (harga sebelum diskon) dihitung server |
| Harga modal | `capitalPrice` (default 0) dan `marketplacePrice` hanya terlihat di admin, tidak pernah di API publik |
| Berat | Gram, integer 1..1.000.000. Kalau `boxWeightGrams` terisi, ongkir memakai berat kardus |
| Dimensi | `productDimension` dan `boxDimension` (lebar/dalam/tinggi/berat + gambar dimensi dari media library). `lengthCm` lama sudah menjadi `depthCm` |
| Produk `published` | Wajib punya ≥ 1 varian `visible`. Berlaku saat publish, menyembunyikan, dan menghapus varian |
| Hapus | Kategori berisi produk aktif, warna yang dipakai varian aktif, dan media yang dipakai ditolak (409) |

`PATCH /admin/products/:id` menerima `variants`: elemen ber-`id` = update, tanpa `id` = varian baru, varian
aktif yang tidak disebut = di-soft delete. Seluruh perubahan produk + varian divalidasi lalu ditulis dalam satu
transaksi (gagal satu = tidak ada yang tersimpan).

Endpoint admin (semua butuh login + permission, mutasi butuh CSRF):

| Path | Permission |
|---|---|
| `GET/POST /admin/room-types`, `GET/PATCH/DELETE /admin/room-types/:id` | `room_type.*` |
| `GET/POST /admin/finishes`, `PATCH/DELETE /admin/finishes/:id` | `finish.*` |
| `GET /admin/care-instructions` | `care_instruction.read` |
| `GET/POST /admin/categories`, `GET/PATCH/DELETE /admin/categories/:id`, `GET /admin/categories/stats` | `category.*` |
| `GET/POST /admin/colors`, `GET/PATCH/DELETE /admin/colors/:id` (finish, swatch, catatan) | `color.*` |
| `GET/POST /admin/collections`, `GET/PATCH/DELETE /admin/collections/:id`, `GET /admin/collections/stats` | `collection.*` |
| `GET/POST /admin/products`, `GET/PATCH/DELETE /admin/products/:id`, `GET /admin/products/stats` | `product.*` |
| `GET /admin/products/bulk` (ekspor CSV), `POST /admin/products/bulk` (impor CSV) | `product.read` / `product.create` |
| `POST /admin/products/:id/variants` | `product.update` |
| `PATCH/DELETE /admin/variants/:id` | `product.update` |
| `POST /admin/variants/:id/stock-adjustments` | `stock.create` |
| `GET /admin/variants/:id/stock-movements` | `stock.read` |
| `POST /admin/products/:id/images` (multipart), `PATCH/DELETE /admin/product-images/:id` | `product.update` |

### Media library (`/admin/media`)

Perpustakaan file bersama (gambar, video, dokumen) dengan folder bertingkat. Detail:

- Folder: `POST/PATCH/DELETE /admin/media/folder`. Path folder disimpan penuh; **rename folder memperbarui path
  seluruh turunan** dalam satu transaksi. Folder hanya bisa dihapus kalau kosong.
- Upload kecil: `POST /admin/media/upload-direct` (multipart). Upload besar (video): `upload-multipart/init` →
  `part` (berulang) → `complete` (atau `abort`), memakai multipart upload S3. Tipe file dideteksi dari **isi**.
- Download: `GET /admin/media/files/:id/download` (file mentah, tanpa envelope). `GET /admin/media/files/:id`
  mengembalikan metadata + URL publik.
- Media yang masih dipakai (gambar produk, swatch warna, cover/banner collection, gambar dimensi, showcase)
  tidak bisa dihapus: **409 `media is in use`**.
- Menaruh media di produk/warna/collection mensyaratkan media berstatus `ready` dan bertipe gambar.

### Taksonomi dan collection

- **Room type** (Living Room, Dining Room, ...) membungkus kategori; kategori wajib punya `roomTypeId`.
- **Finish** (Wood, Fabric, ...) dipakai warna, bersama swatch (media) dan catatan.
- **Care instruction** adalah daftar teks perawatan yang dipilih per produk (`careInstructionIds`).
- **Collection** = kumpulan **varian** (bukan produk) dengan cover/banner dari media library, status
  `draft`/`published`, urutan item mengikuti `variantIds`. `PATCH` dengan `variantIds` mengganti seluruh isi.

### Impor/ekspor CSV produk

`GET /admin/products/bulk` mengunduh `products.csv` (satu baris per varian). `POST /admin/products/bulk`
(multipart, field `file`) membaca CSV dengan format yang sama dan mengembalikan
`{ total, success, failed, results: [{ row, baseSku, status, productId?, error? }] }`. Setiap produk diproses
dalam transaksinya sendiri: baris yang gagal tidak membatalkan produk lain. Hasil ekspor bisa diimpor kembali
(round trip identik). Parser/serializer CSV ada di belakang port `CsvCodec` (`csv-parse`, `csv-stringify`).

### Endpoint publik

Tanpa login, tanpa kolom audit atau data internal. Bentuk respons mengikuti storefront lama (`Public*Dto`
di `@khena/shared`) di dalam envelope monorepo.

| Path | Isi |
|---|---|
| `GET /api/categories` | Room type aktif beserta kategori `published`-nya (`page`, `limit` per room type; `roomType` = slug) |
| `GET /api/collections` | Collection `published`: `coverImage`, `heroImage`, `totalProducts`, `hasSoldOutProduct` |
| `GET /api/products` | `search`, `room`, `category`, `collection` (slug), `color` (id), `minPrice`, `maxPrice`, `sort` (`newest` default, `price_asc`, `price_desc`, `name`, atau gaya lama `price`/`name` + `orderDir`), `page`, `limit` (default **12**, maks 48) |
| `GET /api/products/:key` | Detail. `:key` dicari sebagai **base SKU** (huruf besar) dulu, lalu slug. 404 kalau tidak tayang |
| `GET /api/products/id/:id` | Detail yang sama, dicari dengan id |
| `GET /api/products/:key/related` | Maks 8 produk: satu collection `published` yang sama dulu, lalu kategori yang sama |

Item daftar: `sku`/`baseSku`, `price` (harga **sebelum** diskon), `discountPercent`, `priceAfterDiscount`
(dibayar), `stock` (angka), `inStock`, `image`. Detail memuat `dimensions.product/box` (+ gambar), `materialAndCare`,
`media` (showcase), dan varian (warna + hex + swatch, `images`, harga, stok).

Produk tayang kalau: produk `published`, kategori `published`, room type aktif, dan punya ≥ 1 varian `visible`
aktif. Harga di daftar = varian visible termurah. Collection hanya tampil kalau `published`.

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
| Email konfirmasi | Checkout online sukses (guest dan user login) mengirim ringkasan order, tautan bayar, dan tautan lacak `APP_PUBLIC_URL/account/orders/<invoice>?token=` ke pembeli (tanpa ditunggu; gagal → log `mail.send_failed`). POS, order sales, dan marketplace tidak mengirim email |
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
