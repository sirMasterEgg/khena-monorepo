# Deploy ke Render

> Instruksi kerja untuk **model AI / engineer** yang mengerjakan deployment. Ikuti tahap **berurutan**.
> Setiap tahap punya kriteria **"Selesai jika"**. Aturan di
> [`instruksi/00-aturan-global.md`](instruksi/00-aturan-global.md) tetap berlaku (clean architecture, test,
> git). Kalau kondisi tidak sesuai dokumen ini, **berhenti dan tanya owner** dengan format `[TANYA]` di
> [`instruksi/README.md`](instruksi/README.md#cara-bertanya-ke-owner) (pakai `deploy/<tahap>` sebagai nomor).

## 0. Ringkasan

Blueprint: [`render.yaml`](../render.yaml) di root repo (sudah ada, commit `38afa35`). Isinya 3 layanan,
semua dari branch `main`:

| Layanan | Tipe Render | App | URL testing (onrender) | URL production (contoh) |
|---|---|---|---|---|
| `khena-backend` | Web service, runtime `node` + Bun | `apps/backend` | `https://khena-backend.onrender.com` | `https://api.khena.co.id` |
| `khena-webclient` | Web service, runtime `node` + Bun | `apps/webclient` | `https://khena-webclient.onrender.com` | `https://khena.co.id` |
| `khena-webadmin` | Static site | `apps/webadmin` | `https://khena-webadmin.onrender.com` | `https://admin.khena.co.id` |

Yang **tidak** dibuat blueprint: PostgreSQL, object storage (S3/R2), akun email/pembayaran/pengiriman.

Alur kerja:

1. **Tahap 1** – kode: env `COOKIE_SAME_SITE` supaya login bisa diuji di domain `*.onrender.com`.
2. **Tahap 2** – siapkan layanan luar (database, storage, kredensial).
3. **Tahap 3** – merge ke `main` dan push (hanya atas perintah owner).
4. **Tahap 4** – buat Blueprint di Render dengan URL onrender (mode testing).
5. **Tahap 5** – seed dan smoke test.
6. **Tahap 6** – pindah ke custom domain (mode production).
7. **Tahap 7** – catatan operasional dan penutupan.

### Pelaku

- **Model**: menulis kode, menjalankan verifikasi, commit, menulis laporan.
- **Owner**: memegang akun Render, Cloudflare/AWS, Midtrans, Biteship, Resend, dan DNS. Langkah bertanda
  **[OWNER]** dikerjakan owner, atau oleh model **hanya** kalau owner memberi akses dan menyuruhnya di sesi
  itu. Jangan pernah menulis secret/kredensial ke file repo, commit, log, atau laporan.

### Fakta yang sudah diverifikasi (jangan diulang)

- Bun di Render memakai `runtime: node`; versi Bun diambil dari file `.bun-version` di root (`1.5.0`).
- `bun install --frozen-lockfile` dengan `NODE_ENV=production` **tetap** memasang devDependencies
  (drizzle-kit, tailwind) di Bun 1.3.13 dan 1.5.0. Build webclient dan webadmin sudah lulus dengan env produksi palsu.
- Backend di-compile (`bun build --compile`) di `buildCommand`; `start` menjalankan `dist/khena-backend`. Migrasi
  (`preDeployCommand`) dan seed tetap berjalan dari source, jadi `node_modules` masih dibutuhkan.
- `startCommand` webclient `cd apps/webclient && bunx next start --port $PORT` sudah diuji (HTTP 200).
- Render mengisi `PORT=10000` untuk web service. Backend membaca `PORT` sendiri.
- `preDeployCommand` (migrasi) hanya ada di plan **berbayar**. `render.yaml` memakai plan `0.5c-512mb`.
- Upload media lewat backend (tidak ada presigned URL), jadi bucket **tidak** perlu aturan CORS.
- Variabel `NEXT_PUBLIC_*` dan `VITE_*` di-inline saat **build**: setelah mengubahnya wajib build ulang,
  bukan restart.

### Kenapa ada Tahap 1

Semua request browser ke backend memakai `credentials: "include"`, dan cookie sesi milik domain backend.
Cookie itu sekarang `SameSite=Lax`, sehingga hanya dikirim kalau webclient/webadmin dan backend berada di
**situs yang sama**. `onrender.com` ada di Public Suffix List, jadi `khena-webadmin.onrender.com` dan
`khena-backend.onrender.com` dihitung dua situs berbeda. Akibatnya di domain onrender tanpa Tahap 1:

| Fitur | Status |
|---|---|
| Katalog, halaman info, guest checkout, pembayaran, webhook, email | Jalan |
| Login pelanggan (akun, wishlist, riwayat pesanan) | **Gagal** |
| Webadmin (semua halaman butuh login) | **Gagal** |

Solusinya: env `COOKIE_SAME_SITE=none` **khusus testing**. Batasannya:

- **Safari memblokir cookie lintas situs.** Uji login hanya di Chrome atau Firefox.
- Proteksi CSRF dari SameSite hilang selama mode ini aktif (admin tetap punya token CSRF; endpoint JSON
  tetap ditahan CORS preflight; yang paling terbuka form multipart lamaran career). Karena itu `none`
  **hanya untuk testing** dan wajib kembali ke `lax` di Tahap 6.

---

## Tahap 1 – Env `COOKIE_SAME_SITE` (kode)

Pelaku: model. Kerjakan di branch kerja dari `claude/dev` (mis. `claude/deploy-render`). Commit tanpa push.

### 1.1 Config

File `apps/backend/src/infrastructure/config/env.ts`:

1. Di `AppConfig.auth`, setelah `cookieSecure`, tambah:
   ```ts
   /** `lax` (default, production). `none` hanya untuk testing lintas situs (*.onrender.com), wajib Secure. */
   cookieSameSite: "lax" | "none";
   ```
2. Di `loadConfig()`, objek `auth`: tambah
   `cookieSameSite: oneOf("COOKIE_SAME_SITE", ["lax", "none"] as const, "lax")`.
3. Setelah objek `auth` dibuat, tolak kombinasi yang tidak sah:
   ```ts
   if (auth.cookieSameSite === "none" && !auth.cookieSecure) {
     throw new Error("COOKIE_SAME_SITE=none requires COOKIE_SECURE=true");
   }
   ```
   (Browser membuang cookie `SameSite=None` tanpa `Secure`; lebih baik gagal saat start.)

### 1.2 Pemakaian

| File | Ubah |
|---|---|
| `apps/backend/src/infrastructure/auth/user-auth.ts` (±baris 97) | `sameSite: "lax"` → `sameSite: config.auth.cookieSameSite` |
| `apps/backend/src/infrastructure/auth/admin-auth.ts` (±baris 87) | sama |
| `apps/backend/src/presentation/http/modules/access/admin-auth.controller.ts` (±baris 42, cookie CSRF) | `"SameSite=Lax"` → `` `SameSite=${c.config.auth.cookieSameSite === "none" ? "None" : "Lax"}` `` |
| `apps/backend/tests/helpers/test-container.ts` (±baris 312) | tambah `cookieSameSite: "lax"` di samping `cookieSecure: false` |

Cari sisa nilai tetap dengan `rg -n "SameSite|sameSite" apps/backend/src`. Komentar yang **menjelaskan**
proteksi SameSite (checkout, user-session plugin, career) dibiarkan.

### 1.3 Peringatan saat start

Di `startup()` pada `apps/backend/src/container.ts` (±baris 1099), kalau
`config.auth.cookieSameSite === "none"`, tulis satu log `logger.warn({ type: "system" }, "...")` dengan
pesan bahasa Inggris huruf kecil, mis.
`"cookie samesite=none is active: testing only, switch back to lax for production"`.

### 1.4 Test

1. `apps/backend/src/infrastructure/config/env.test.ts`:
   - Tambah `"COOKIE_SAME_SITE"` ke daftar `MANAGED_KEYS` (di samping `"COOKIE_SECURE"`).
   - Test baru (ikuti gaya test `cookieSecure` di file itu):
     - default `cookieSameSite` = `"lax"`;
     - `COOKIE_SAME_SITE=none` + `COOKIE_SECURE=true` → `"none"`;
     - `COOKIE_SAME_SITE=none` tanpa `COOKIE_SECURE=true` → throw `COOKIE_SAME_SITE=none requires COOKIE_SECURE=true`;
     - `COOKIE_SAME_SITE=strict` → throw (nilai tidak dikenal).
2. `apps/backend/src/presentation/http/app.auth.test.ts`: tiru test "menambahkan Secure kalau
   COOKIE_SECURE=true" (±baris 74). Test baru: dengan config `cookieSecure: true, cookieSameSite: "none"`,
   cookie sesi berisi `SameSite=None` dan `Secure`. Kalau ada test yang memeriksa cookie CSRF dari
   `GET /api/admin/auth/csrf`, tambahkan juga pemeriksaan `SameSite=None` untuk mode itu; kalau tidak ada,
   buat satu.
3. Test lama yang memeriksa `SameSite=Lax` harus tetap lulus tanpa diubah.

### 1.5 Dokumentasi dan blueprint

1. `apps/backend/.env.example`: di bawah `COOKIE_SECURE`, tambah
   ```
   # lax (default, production) | none (HANYA testing lintas situs, mis. *.onrender.com; wajib COOKIE_SECURE=true).
   COOKIE_SAME_SITE=lax
   ```
2. `apps/backend/README.md`: tabel env, setelah baris `COOKIE_SECURE`, tambah baris
   `| `COOKIE_SAME_SITE` | `lax` | `lax` / `none`. `none` hanya untuk testing lintas situs, wajib `COOKIE_SECURE=true` |`.
3. `render.yaml`, layanan `khena-backend`, setelah `COOKIE_SECURE`:
   ```yaml
      - key: COOKIE_SAME_SITE # none = testing di *.onrender.com; lax = production (custom domain)
        sync: false
   ```
   Lalu ubah komentar `PENTING` di kepala file: custom domain wajib untuk production; untuk testing di
   `*.onrender.com` isi `COOKIE_SAME_SITE=none` (lihat `docs/deploy-render.md`).

### 1.6 Verifikasi dan commit

```sh
bun run check
bun run verify
```

Commit: `feat(backend): samesite cookie lewat env untuk testing di onrender`.

**Selesai jika:**

- [ ] Tanpa env baru, perilaku sama persis (cookie `SameSite=Lax`, semua test lama lulus).
- [ ] `COOKIE_SAME_SITE=none` tanpa `COOKIE_SECURE=true` membuat server gagal start dengan pesan jelas.
- [ ] Cookie sesi user, sesi admin, dan cookie CSRF memakai `SameSite=None; Secure` di mode `none`.
- [ ] Log peringatan muncul saat start di mode `none`.
- [ ] `.env.example`, README backend, dan `render.yaml` diperbarui.
- [ ] `bun run check` dan `bun run verify` lulus; satu commit.

---

## Tahap 2 – Layanan luar [OWNER]

Model menyiapkan daftar periksa dan menunggu owner mengisi. Semua nilai diisi **di dashboard Render**
(Tahap 4), bukan di repo.

| Kebutuhan | Saran untuk testing | Nilai yang dihasilkan |
|---|---|---|
| PostgreSQL | Render Postgres, region **singapore** (sama dengan web service). Plan free kedaluwarsa setelah 30 hari | *Internal Database URL* → `DATABASE_URL` |
| Object storage | Cloudflare R2: buat **dua** bucket: bucket media dengan akses publik (`r2.dev` atau custom domain) dan bucket privat **tanpa** akses publik, lalu buat API token S3 (langkahnya di bawah) | `S3_ENDPOINT` (`https://<account-id>.r2.cloudflarestorage.com`), `S3_REGION=auto`, `S3_BUCKET`, `S3_PRIVATE_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `MEDIA_PUBLIC_BASE_URL` (URL publik bucket, tanpa trailing slash) |
| Pembayaran | Midtrans **sandbox** | `MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION=false` |
| Pengiriman | Biteship (pakai API key testing kalau tersedia). `fake` ditolak di production | `BITESHIP_API_KEY`, `SHIPPING_ORIGIN_POSTAL_CODE` (5 digit) |
| Email | Resend. Tanpa domain terverifikasi, Resend hanya mengirim dari `onboarding@resend.dev` ke email pemilik akun Resend; cukup untuk testing | `RESEND_API_KEY`, `MAIL_FROM` (mis. `Khena <onboarding@resend.dev>`) |
| WhatsApp | Nomor toko | `NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER` (`62` + 8–13 digit) |
| Captcha | Cloudflare Turnstile (gratis), satu widget untuk testing dan production; langkahnya di bawah | *Site Key* → `NEXT_PUBLIC_TURNSTILE_SITE_KEY` dan `VITE_TURNSTILE_SITE_KEY`, *Secret Key* → `TURNSTILE_SECRET_KEY` |

### Membuat bucket R2

1. Buat dua bucket, mis. `khena-media` dan `khena-private`.
2. `khena-media`: aktifkan akses publik (`r2.dev` atau custom domain).
3. `khena-private`: **jangan** diubah. Di tab Settings, *Public Development URL* harus **Disabled** dan *Custom Domains*
   harus kosong. Isinya CV dan lampiran pesan pengunjung.
4. Buat satu API token **Object Read & Write** yang dibatasi ke dua bucket itu saja, lalu isi ke `S3_ACCESS_KEY_ID` dan
   `S3_SECRET_ACCESS_KEY`.

### Membuat widget Turnstile

1. Cloudflare Dashboard → **Turnstile** → **Add widget**. Domain tidak perlu memakai DNS Cloudflare.
2. Hostname: `<webclient>.onrender.com` dan `<webadmin>.onrender.com` (URL asli dari Tahap 4 langkah 4), serta domain
   production (mis. `khena.co.id`; `admin.khena.co.id` dan subdomain lain ikut tercakup). Tanpa `https://`, port, atau
   path. **Jangan** menambahkan `localhost` atau `onrender.com` saja: yang terakhir mengizinkan semua situs di Render.
3. Widget mode: **Managed**.
4. Salin *Site Key* ke env `khena-webclient` dan `khena-webadmin` (nilainya sama), dan *Secret Key* ke env `khena-backend`, langsung di Render. Secret Key
   tidak boleh masuk repo atau chat.

**Selesai jika:** owner menyatakan semua nilai di tabel siap.

---

## Tahap 3 – Merge ke `main` dan push [OWNER menyuruh]

Render membaca `render.yaml` dari branch `main` di GitHub. Aturan repo melarang push tanpa perintah, jadi
lakukan tahap ini **hanya** kalau owner menyuruh di sesi itu.

```sh
# branch kerja Tahap 1 → claude/dev → dev → main (fast-forward bila bisa)
git checkout claude/dev && git merge --ff-only <branch-kerja> && git push origin claude/dev
git checkout dev && git merge --ff-only claude/dev && git push origin dev
git checkout main && git merge --ff-only dev && git push origin main
```

Kalau `--ff-only` gagal, **berhenti** dan tanya owner (jangan force push, jangan rebase branch bersama).

**Selesai jika:** `origin/main` memuat commit Tahap 1 (`git branch -r --contains 724d27a`) beserta
`render.yaml` + `.bun-version`.

---

## Tahap 4 – Buat Blueprint, mode testing (onrender) [OWNER]

1. Render Dashboard → **New → Blueprint** → hubungkan repo GitHub `khena-monorepo`, branch `main`.
2. Render menampilkan 3 layanan dan meminta semua nilai `sync: false`. Isi dengan tabel di bawah. Secret
   auth (`BETTER_AUTH_SECRET`, `ADMIN_BETTER_AUTH_SECRET`, `CSRF_SECRET`) dibuat
   otomatis. **Jangan** isi manual.
3. Klik **Apply**. Build pertama bisa gagal kalau URL belum tepat; lanjut ke langkah 4.
4. Buka tiap layanan dan catat URL aslinya (pojok kiri atas). Kalau nama sudah dipakai orang lain, Render
   menambah akhiran acak (mis. `khena-backend-x1y2.onrender.com`). Kalau berbeda dari tabel, perbaiki semua
   env yang memuat URL itu (Environment → Edit), lalu:
   - backend: **Manual Deploy → Deploy latest commit**;
   - webclient dan webadmin: **Manual Deploy → Clear build cache & deploy** (URL di-inline saat build).

Semua URL memakai `https://` dan **tanpa** trailing slash. `<backend>`, `<webclient>`, `<webadmin>` =
URL onrender asli dari langkah 4.

### khena-backend

| Key | Nilai testing |
|---|---|
| `DATABASE_URL` | dari Tahap 2 |
| `APP_PUBLIC_URL` | `https://<webclient>` |
| `ADMIN_APP_URL` | `https://<webadmin>` |
| `BETTER_AUTH_URL` | `https://<backend>` |
| `COOKIE_SAME_SITE` | **`none`** |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_PRIVATE_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `MEDIA_PUBLIC_BASE_URL` | dari Tahap 2 |
| `BITESHIP_API_KEY`, `SHIPPING_ORIGIN_POSTAL_CODE` | dari Tahap 2 |
| `MIDTRANS_SERVER_KEY` | dari Tahap 2 (sandbox) |
| `MIDTRANS_IS_PRODUCTION` | `false` |
| `MIDTRANS_FINISH_REDIRECT_URL` | `https://<webclient>/checkout/finish` |
| `MAIL_FROM`, `RESEND_API_KEY` | dari Tahap 2 |
| `TURNSTILE_SECRET_KEY` | Secret Key widget dari Tahap 2 |

### khena-webclient

| Key | Nilai testing |
|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | `https://<backend>` (tanpa `/api`) |
| `NEXT_PUBLIC_APP_URL` | `https://<webclient>` |
| `NEXT_PUBLIC_MEDIA_BASE_URL` | sama dengan `MEDIA_PUBLIC_BASE_URL` backend |
| `NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER` | dari Tahap 2 |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Site Key widget dari Tahap 2 |

### khena-webadmin

| Key | Nilai testing |
|---|---|
| `VITE_API_BASE_URL` | `https://<backend>` (tanpa `/api`) |
| `VITE_TURNSTILE_SITE_KEY` | Site Key widget dari Tahap 2 (sama dengan webclient) |

5. Midtrans Dashboard (sandbox) → Settings → Payment → Notification URL:
   `https://<backend>/api/payments/midtrans/notification`.

**Selesai jika:**

- [ ] Ketiga layanan berstatus **Live**.
- [ ] `curl https://<backend>/api/health` → HTTP 200 dengan `"status":"ok"` dan `"database":true`.
- [ ] Log backend memuat peringatan `cookie samesite=none is active ...` (bukti mode testing aktif).
- [ ] Log deploy backend menunjukkan `preDeployCommand` (`db:migrate`) sukses.

Kalau backend gagal start, baca pesan `Missing env: ...` / `... must ...` di Logs: hampir selalu env yang
kosong atau salah format (lihat validasi di `apps/backend/src/infrastructure/config/env.ts`).

---

## Tahap 5 – Seed dan smoke test

### 5.1 Seed [OWNER]

Render → `khena-backend` → **Shell** (hanya plan berbayar):

```sh
bun run --cwd apps/backend seed
```

Membuat role Owner + semua permission, care instruction default, dan admin `admin@khena.local` /
`password123`. **Jangan** pakai `--sample` di database yang akan menjadi production.

Seed **tidak** dimasukkan ke `preDeployCommand`: seeder membuat ulang `admin@khena.local` / `password123`
kalau email itu tidak ada lagi. Jalankan ulang seed secara manual hanya setelah deploy yang menambah
permission baru.

### 5.2 Smoke test (Chrome atau Firefox, bukan Safari)

Di mode testing jangan pakai jendela incognito/private: cookie lintas situs diblokir di sana.

| # | Langkah | Hasil yang diharapkan |
|---|---|---|
| 1 | Buka `https://<webadmin>`, login `admin@khena.local` / `password123` | Masuk dashboard |
| 2 | Profile → ganti password admin | Berhasil; login ulang dengan password baru |
| 3 | Upload gambar di Media Library | Gambar tampil (URL dari `MEDIA_PUBLIC_BASE_URL`) |
| 4 | Buat kategori + produk visible dengan stok | Tersimpan |
| 5 | Buka `https://<webclient>/shop` | Produk dari langkah 4 langsung muncul (storefront tanpa cache, K61) |
| 6 | Daftar akun pelanggan, logout, login lagi | Berhasil; halaman `/account` terbuka |
| 7 | Checkout sebagai guest sampai Midtrans sandbox, bayar dengan simulator sandbox | Halaman `/checkout/finish`; order berstatus dibayar di webadmin; lonceng notifikasi admin menyala |
| 8 | Email konfirmasi order | Masuk ke email pemilik akun Resend (kalau `onboarding@resend.dev`) |
| 9 | Lupa password pelanggan | Email reset terkirim, tautan membuka `https://<webclient>/reset-password` |
| 10 | Kirim form `/contact` dan newsletter di footer | Berhasil. Kalau semua form gagal, cari `captcha.error` di log: kode `110200` = domain belum terdaftar di widget, `400020` = Site Key salah. `captcha.unavailable` = Secret Key salah atau Cloudflare tidak terjangkau |
| 11 | `curl -X POST https://<backend>/api/newsletter/subscribe -H "content-type: application/json" -d '{"email":"uji@example.com"}'` | HTTP 403 `CAPTCHA_FAILED` |
| 12 | Kirim lamaran dengan CV PDF di halaman karier dan pesan dengan lampiran di `/contact`, lalu unduh keduanya di webadmin (Applications, Messages) | Kedua file terunduh dan bisa dibuka |
| 13 | Di R2, buka `khena-private` dan salin key salah satu objek (`attachments/…`), lalu di jendela tanpa login buka `<MEDIA_PUBLIC_BASE_URL>/<key>` dan `https://<backend>/api/admin/applicants/<uuid acak>/cv` | Yang pertama 404, yang kedua 401. Bucket `khena-media` tidak punya folder `attachments/` |

Catat hasilnya. Kalau ada yang gagal, sertakan potongan log Render (tanpa secret/cookie/token) dan berhenti
dengan `[TANYA] deploy/5`.

**Selesai jika:** semua baris tabel lulus dan owner menyetujui hasil testing.

---

## Tahap 6 – Pindah ke custom domain (mode production) [OWNER]

Syarat: ketiga aplikasi di bawah **satu** domain (mis. `khena.co.id`, `admin.khena.co.id`,
`api.khena.co.id`). Subdomain dari satu domain dihitung situs yang sama, jadi `SameSite=Lax` kembali bekerja.

1. Tiap layanan → Settings → **Custom Domains** → tambah domainnya; atur DNS sesuai petunjuk Render dan
   tunggu sertifikat terbit. Pastikan domain production sudah ada di daftar hostname widget Turnstile (Tahap 2).
2. Ubah env (semua `https://`, tanpa trailing slash):

   | Layanan | Key | Nilai baru |
   |---|---|---|
   | backend | `APP_PUBLIC_URL` | `https://khena.co.id` |
   | backend | `ADMIN_APP_URL` | `https://admin.khena.co.id` |
   | backend | `BETTER_AUTH_URL` | `https://api.khena.co.id` |
   | backend | `COOKIE_SAME_SITE` | **`lax`** |
   | backend | `MIDTRANS_FINISH_REDIRECT_URL` | `https://khena.co.id/checkout/finish` |
   | backend | `MAIL_FROM` | alamat di domain yang sudah diverifikasi di Resend |
   | backend | `MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION=true`, `BITESHIP_API_KEY` | kredensial live (saat siap go-live) |
   | webclient | `NEXT_PUBLIC_API_BASE_URL` | `https://api.khena.co.id` |
   | webclient | `NEXT_PUBLIC_APP_URL` | `https://khena.co.id` |
   | webadmin | `VITE_API_BASE_URL` | `https://api.khena.co.id` |

3. Deploy ulang: backend **Deploy latest commit**; webclient dan webadmin **Clear build cache & deploy**.
4. Midtrans Dashboard → Notification URL → `https://api.khena.co.id/api/payments/midtrans/notification`
   (sandbox dan/atau production sesuai kredensial).
5. Opsional: matikan domain `*.onrender.com` (Settings → Render Subdomain → Disabled) supaya hanya custom
   domain yang dipakai.
6. Kalau database testing akan dipakai sebagai production, hapus data uji (order, akun pelanggan, produk
   uji) atau buat database baru lalu ulangi Tahap 5.1. Tanya owner dulu (`[TANYA] deploy/6`).
7. Ulangi smoke test Tahap 5.2, **termasuk di Safari**.

**Selesai jika:**

- [ ] Log backend **tidak** lagi memuat peringatan `cookie samesite=none ...`.
- [ ] Smoke test Tahap 5.2 lulus di Chrome dan Safari dengan custom domain.

---

## Tahap 7 – Catatan operasional dan penutupan

- **Migrasi** otomatis lewat `preDeployCommand` backend. Kalau backend diturunkan ke plan `free`, hapus
  baris itu dan jalankan `bun run --cwd apps/backend db:migrate` secara manual (tanya owner dulu).
- **Seed** manual, lihat Tahap 5.1.
- **Auto deploy** aktif untuk setiap commit di `main`. `buildFilter` membuat layanan hanya di-build ulang
  kalau folder app-nya, `packages/shared`, lockfile, `.bun-version`, `tsconfig.base.json`, atau
  `render.yaml` berubah.
- **Log** backend keluar sebagai JSON di stdout (tab Logs Render). File di `LOG_DIR` hilang setiap
  deploy/restart karena disk Render sementara.
- **[OWNER] Env revalidate lama**: kalau layanan Render sudah pernah dibuat, hapus manual
  `STOREFRONT_REVALIDATE_URL` dan `STOREFRONT_REVALIDATE_SECRET` (backend) serta `REVALIDATE_SECRET`
  (webclient) di tab Environment kalau masih ada. Env sisa tidak dibaca aplikasi, jadi tidak mengganggu.
- **[OWNER] Env bucket privat**: buat bucketnya dan isi `S3_PRIVATE_BUCKET` (backend) **sebelum** commit instruksi 30 masuk ke
  `main`, dan pastikan token S3 mencakup bucket itu. Tanpa env, backend gagal start; tanpa izin token, kirim CV/lampiran gagal.
- **[OWNER] Env Turnstile**: isi `TURNSTILE_SECRET_KEY` (backend), `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (webclient), dan
  `VITE_TURNSTILE_SITE_KEY` (webadmin) **sebelum** commit instruksi 29 masuk ke `main`. Tanpa itu, start backend serta
  build webclient dan webadmin gagal. Setiap layanan di-deploy terpisah: selama jeda itu, dan di tab browser yang belum di-refresh, pengiriman form dan login admin bisa gagal.
- **[OWNER] Admin tidak bisa login**: kalau pesannya "security check is unavailable", Cloudflare tidak terjangkau dari
  browser atau server. Tunggu sampai pulih; sesi admin yang sudah ada tetap jalan (K66).
- **Bun dinaikkan**: ubah `.bun-version` dan `packageManager` di `package.json` bersamaan.
- **Env baru di backend**: tambahkan juga ke `render.yaml` (pakai `sync: false` untuk secret / nilai yang
  bergantung domain) dan ke tabel di dokumen ini.

Penutupan (model): tambahkan baris status di bawah, commit
`docs(docs): status deploy render`.

## Status

| Tahap | Status | Catatan |
|---|---|---|
| 1 | Selesai (724d27a) | Cookie sesi diuji di `infrastructure/auth/auth-cookies.test.ts`, bukan `app.auth.test.ts`, karena handler better-auth di test HTTP palsu |
| 2 | Menunggu owner | |
| 3 | Selesai (c9cac87) | `claude/dev`, `dev`, dan `main` sudah di-push |
| 4 | Belum | |
| 5 | Belum | |
| 6 | Belum | |
