# Deploy ke Render

Blueprint: [`render.yaml`](../render.yaml) di root repo. Isinya 3 layanan, semua dari branch `main`:

| Layanan | Tipe Render | App | Contoh domain |
|---|---|---|---|
| `khena-backend` | Web service (runtime Node + Bun) | `apps/backend` | `https://api.khena.co.id` |
| `khena-webclient` | Web service (runtime Node + Bun) | `apps/webclient` | `https://khena.co.id` |
| `khena-webadmin` | Static site | `apps/webadmin` | `https://admin.khena.co.id` |

Database PostgreSQL dan object storage (S3/R2) **tidak** dibuat oleh blueprint: siapkan sendiri lalu isi
URL/kredensialnya. Versi Bun dikunci di `.bun-version` (samakan dengan `packageManager` di `package.json`
kalau Bun dinaikkan).

## Syarat: satu domain untuk ketiga aplikasi

Cookie auth backend memakai `SameSite=Lax`. Browser hanya mengirim cookie itu kalau webclient/webadmin dan
backend berada di **situs yang sama** (domain terdaftar yang sama). Karena `onrender.com` ada di Public
Suffix List, `khena-backend.onrender.com` dan `khena-webclient.onrender.com` dihitung sebagai dua situs
berbeda, sehingga **login tidak akan jalan di domain bawaan Render**. Pakai custom domain di bawah satu
domain, misalnya `khena.co.id`, `admin.khena.co.id`, `api.khena.co.id`.

## Langkah

1. Siapkan PostgreSQL (mis. Render Postgres di region `singapore`, salin *Internal Database URL*) dan bucket
   S3-compatible dengan akses baca publik (atau CDN) untuk media.
2. Render Dashboard → **New → Blueprint** → pilih repo ini, branch `main`. Render membaca `render.yaml`.
3. Isi semua nilai `sync: false` yang diminta (tabel di bawah). Secret auth dan
   `STOREFRONT_REVALIDATE_SECRET` dibuat otomatis oleh Render; `REVALIDATE_SECRET` webclient otomatis
   disalin dari backend.
4. Setelah layanan dibuat, tambahkan custom domain di tiap layanan (Settings → Custom Domains) dan atur DNS
   sesuai petunjuk Render. Pastikan semua URL yang diisi di langkah 3 memakai domain ini.
5. Seed data wajib **sekali** lewat Render Shell layanan `khena-backend`:

   ```sh
   bun run --cwd apps/backend seed
   ```

   Ini membuat role Owner, permission, care instruction default, dan admin `admin@khena.local` /
   `password123`. **Segera login ke webadmin dan ganti email + password admin itu.**
6. Atur Midtrans Dashboard → Payment Notification URL ke `https://api.<domain>/api/payments/midtrans/notification`.

## Nilai yang diisi saat membuat Blueprint

Semua URL memakai `https://` dan **tanpa** trailing slash.

### khena-backend

| Key | Isi |
|---|---|
| `DATABASE_URL` | URL PostgreSQL |
| `APP_PUBLIC_URL` | `https://<domain>` |
| `ADMIN_APP_URL` | `https://admin.<domain>` |
| `BETTER_AUTH_URL` | `https://api.<domain>` |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Kredensial object storage (R2: region `auto`) |
| `MEDIA_PUBLIC_BASE_URL` | Base URL publik bucket/CDN |
| `BITESHIP_API_KEY` | API key Biteship |
| `SHIPPING_ORIGIN_POSTAL_CODE` | Kode pos gudang (5 digit) |
| `MIDTRANS_SERVER_KEY` | Server key Midtrans |
| `MIDTRANS_IS_PRODUCTION` | `true` (live) / `false` (sandbox) |
| `MIDTRANS_FINISH_REDIRECT_URL` | `https://<domain>/checkout/finish` |
| `MAIL_FROM` | `Khena <no-reply@<domain terverifikasi di Resend>>` |
| `RESEND_API_KEY` | API key Resend (ganti `MAILER_DRIVER` ke `mailtrap` + isi `MAILTRAP_API_TOKEN` kalau memakai Mailtrap) |
| `STOREFRONT_REVALIDATE_URL` | `https://<domain>/api/revalidate` |

### khena-webclient

| Key | Isi |
|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | `https://api.<domain>` (tanpa `/api`) |
| `NEXT_PUBLIC_APP_URL` | `https://<domain>` |
| `NEXT_PUBLIC_MEDIA_BASE_URL` | Sama dengan `MEDIA_PUBLIC_BASE_URL` backend |
| `NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER` | `62` + 8–13 digit. Build gagal kalau kosong/placeholder |

### khena-webadmin

| Key | Isi |
|---|---|
| `VITE_API_BASE_URL` | `https://api.<domain>` (tanpa `/api`) |

## Catatan operasional

- **Migrasi** berjalan otomatis di `preDeployCommand` backend (`db:migrate`) sebelum versi baru menerima
  traffic. `preDeployCommand` hanya ada di plan berbayar; kalau backend diturunkan ke plan `free`, hapus
  baris itu dan jalankan migrasi manual (atau gabungkan ke `startCommand`).
- **Seed** tidak dijalankan otomatis. Jalankan ulang `bun run --cwd apps/backend seed` di Shell backend
  setelah deploy yang menambah permission baru (role Owner disinkronkan ke semua permission). Seeder membuat
  ulang `admin@khena.local` kalau email itu tidak ada lagi, jadi hapus/nonaktifkan admin itu lagi bila perlu.
- **Variabel `NEXT_PUBLIC_*` dan `VITE_*` di-inline saat build.** Mengubahnya butuh build ulang (Manual
  Deploy → *Clear build cache & deploy* kalau perlu), bukan sekadar restart.
- **Log** backend keluar sebagai JSON di stdout (terlihat di tab Logs Render). File log di `LOG_DIR` ikut
  hilang setiap deploy/restart karena disk Render sementara.
- **Auto deploy** aktif untuk setiap commit di `main`; `buildFilter` membuat layanan hanya di-build ulang
  kalau folder app-nya, `packages/shared`, lockfile, atau `render.yaml` berubah.
