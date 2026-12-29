# Instruksi Implementasi Khena Monorepo

> Folder ini berisi instruksi kerja untuk **model AI / junior engineer** yang mengimplementasikan
> monorepo Khena. Instruksi ditulis supaya bisa diikuti **tanpa menebak**: setiap tahap punya
> langkah konkret dan kriteria **"Selesai jika"**.

---

## Urutan Membaca dan Mengerjakan

**Wajib dibaca sebelum menulis kode apa pun:** [`00-aturan-global.md`](00-aturan-global.md).
Aturan di dokumen itu berlaku untuk **semua** instruksi di bawah dan menang kalau ada yang bertentangan.

Kerjakan **berurutan**. Jangan mulai instruksi berikutnya sebelum instruksi sebelumnya selesai
(semua "Selesai jika" tercentang dan sudah di-commit).

| No | Dokumen | Isi | Bergantung pada | Status |
|---|---|---|---|---|
| 00 | [Aturan Global](00-aturan-global.md) | Aturan yang berlaku untuk semua instruksi: arsitektur, envelope, soft delete, audit, log, test, git | - | Acuan |
| 01 | *(instruksi lama, di repo `khena-backend`)* | Auth administrator pindah ke better-auth | - | **Digantikan oleh 04** (lihat bawah) |
| 02 | [Fondasi Monorepo](02-fondasi-monorepo.md) | Workspace, `packages/shared`, scaffold 3 app, Playwright, turbo | 00 | Selesai (d14a610) |
| 03 | [Backend: Fondasi](03-backend-fondasi.md) | Config, DB, audit, error + envelope, logger, use case runner, endpoint log, health | 02 | Selesai (cf123fb) |
| 04 | [Backend: Auth & RBAC](04-backend-auth-rbac.md) | 2 instance better-auth (user & admin), CSRF, RBAC, administrator, role, seeder | 03 | Selesai (39ce174) |
| 05 | [Backend: Katalog & Media](05-backend-katalog-media.md) | Kategori, warna, produk, varian, stok ledger, upload gambar (S3/MinIO), API publik katalog | 04 | Selesai (91b80dc) |
| 06 | [Backend: Checkout & Order](06-backend-checkout-order.md) | Ongkir Biteship, checkout, Midtrans + webhook, order admin, riwayat order user | 05 | Selesai (e91aa00) |
| 07 | [Webadmin](07-webadmin.md) | Dashboard admin (Vite + Mantine): login, RBAC, katalog, order, admin/role, log, e2e | 06 | Selesai (57b1275) |
| 08 | [Webclient](08-webclient.md) | Storefront (Next.js): katalog, keranjang, akun, checkout + bayar, riwayat order, log, e2e | 06 | Selesai (f5038b4) |
| 09 | [Roadmap Fase Lanjutan](09-roadmap-fase-lanjutan.md) | Sisa rencana setelah 10–31 (operasional, CI, deploy, waitlist, isi Settings) | 31 | Rencana |
| 10 | [Fondasi Paritas UI](10-fondasi-paritas-ui.md) | Repo lama sebagai saudara, harness screenshot banding, tema + layout + navigasi webadmin identik, halaman placeholder | 07, 08 | Selesai (2077a0b) |
| 11 | [Backend: Katalog Lanjutan & Media Library](11-backend-katalog-lanjutan-media.md) | Media library (folder, multipart), room type, finish, care instruction, collection, field produk/varian/warna lama, API publik katalog versi lama | 10 | Selesai |
| 12 | [Webadmin: Katalog Identik](12-webadmin-katalog-identik.md) | Media Library, Categories, Color, Products, Collections persis backpanel | 11 | Selesai (565047b) |
| 13 | [Stok, Supplier & Purchase Order](13-stok-supplier-purchase-order.md) | Backend + webadmin: halaman Stocks, CSV stok, supplier, PO draft → received | 12 | Selesai (c6efe83) |
| 14 | [Customer & Diskon](14-customer-diskon.md) | Backend + webadmin: customer + segmen, diskon/promo, validasi promo di checkout | 13 | Selesai (1ac17bc) |
| 15 | [Order Lanjutan: Order Sales, POS, Delivery, Marketplace](15-order-lanjutan.md) | Backend + webadmin: Orders identik, Order Sales, POS, packing, cetak dokumen, Deliveries, Marketplaces + CSV | 14 | Selesai (cb327e2) |
| 16 | [CMS, Karier, Pesan, Dashboard, Users & Roles](16-cms-karier-pesan-dashboard.md) | Backend + webadmin: Pages (CMS), Jobs, Applications, Contact Messages, Newsletter, Dashboard, Pending Tasks, Users & Roles, Settings placeholder | 15 | Selesai (1ca1c60) |
| 17 | [Webclient Identik](17-webclient-identik.md) | Seluruh storefront persis khena-website: landing, shop, PDP, wishlist, drawer, akun + riwayat order, lupa password, checkout + promo, info/about/contact/showroom/career | 16 | Selesai (15c1f0e) |
| 18 | [Storefront Jujur, Data Situs, Katalog Dinamis](18-storefront-jujur-katalog-data-situs.md) | Divergensi + baseline regresi parity, hapus janji gratis ongkir/diskon 10%/pickup/waitlist, `SITE_INFO`, katalog PDF dari CMS (ukuran & halaman otomatis) | 17 | Selesai (242e377) |
| 19 | [Settings, Profile, Users and Roles](19-settings-profile-admin.md) | Settings satu menu dengan tab, endpoint + halaman Profile admin, dropdown Users and Roles | 18 | Selesai (3dcde31) |
| 20 | [Notifikasi Admin Realtime](20-notifikasi-admin-realtime.md) | Tabel notifikasi + status baca per admin, pemicu (order dibayar, pesan, lamaran, stok, lead, newsletter), SSE, lonceng webadmin | 19 | Selesai (603ea96) |
| 21 | [Diskon VIP & Newsletter](21-diskon-vip-newsletter.md) | Sasaran diskon `vip_customer` dan `newsletter_subscribers` benar-benar berlaku | 20 | Selesai (3bfca90) |
| 22 | [Tombol Tanpa Fungsi, Duplikat Produk, Alt Hero](22-webadmin-tombol-mati-duplikat-alt-hero.md) | Beranda admin tanpa dashboard, Go Back, Send email (`mailto:`), duplikat produk, alt text hero tersimpan | 21 | Selesai (b62bb02) |
| 23 | [Email: Resend, Mailtrap, Console](23-email-resend-mailtrap.md) | Driver email `console` (dev), `outbox` (test), `resend` (utama), `mailtrap` (alternatif, sending/sandbox); reset password memakai driver terpilih | 22 | Selesai (883c11b) |
| 24 | [Email Order, Env WhatsApp, Ganti Password](24-email-order-env-whatsapp-ganti-password.md) | Email konfirmasi order berisi tautan lacak (guest bisa melacak dari perangkat lain), build production menolak nomor WhatsApp placeholder, ganti password di halaman akun webclient | 23 | Selesai (cb8823f) |
| 25 | [Perbaikan Katalog Admin](25-perbaikan-katalog-admin.md) | Menu Care Instructions + seed default (produk bisa disimpan lagi), umpan balik form gagal validasi, berat kg di PDP, warna tanpa material type, ringkasan detail produk | 24 | Selesai (516c04f) |
| 26 | [Perbaikan Order & Data Tampilan](26-perbaikan-order-dan-data-tampilan.md) | Validasi telepon checkout, invoice tanpa catatan internal, nama kasir POS, format tanggal, nama pelaku di Stocks, angka statistik konsisten | 25 | Selesai (5fc5add) |
| 27 | [Akses, Cache, Form & Teks](27-akses-cache-form-dan-teks.md) | Aksi sesuai permission + halaman Access denied, revalidasi storefront on-demand, pesan error form, teks UI Inggris, jamak, Deliveries | 26 | Selesai (1095370) |
| 28 | [Hapus Sistem Revalidate](28-hapus-revalidate-storefront.md) | Storefront tanpa cache data: hapus endpoint `/api/revalidate`, tag, secret, dan pemicunya di backend; semua halaman dirender per request (membatalkan 27 tahap 2–3) | 27 | Selesai (33297ad) |
| 29 | [Turnstile di Form Webclient dan Login Webadmin](29-turnstile-form-webclient.md) | Cloudflare Turnstile di delapan form storefront (kontak, lamaran, katalog, newsletter, sign in, daftar, lupa password, checkout) dan login webadmin: token dari browser, diperiksa backend sebelum request diproses | 28 | Selesai (8f4db9a) |
| 30 | [Bucket Privat untuk CV dan Lampiran](30-bucket-privat-file-pengunjung.md) | CV pelamar dan lampiran pesan pindah dari bucket media yang publik ke bucket tanpa akses publik; unduhan admin tetap lewat backend dengan pemeriksaan sesi dan permission | 29 | Selesai (c928cce) |
| 31 | [Upload Admin 500 MB dan Magic Byte](31-upload-admin-500mb-magic-byte.md) | Upload admin sampai 500 MB dikirim per 10 MB (multipart S3 asli), gambar besar Pages lewat endpoint sendiri, batas CSV dijaga backend, tipe file diperiksa dari isinya di browser dan backend | 30 | Selesai (363898d) |

07 dan 08 boleh dikerjakan setelah 06 dalam urutan apa pun, tetapi **jangan paralel dalam satu sesi**.

10–17 **wajib berurutan** (setiap instruksi bergantung pada sebelumnya). Instruksi 10–17 ditulis untuk
model yang lebih murah: setiap tahap menyebut file lama yang disalin, file baru yang dibuat, aturan bisnis,
dan perintah verifikasi. Keputusan owner untuk seri ini: K18–K29 di [00 §13.1](00-aturan-global.md#131-keputusan-tambahan-2026-12-10-berlaku-untuk-instruksi-1017).

18–27 **wajib berurutan** dan ditulis dengan format yang sama. Keputusan owner untuk seri ini: K31–K54 di
[00 §13.3](00-aturan-global.md#133-keputusan-tambahan-2026-12-11-berlaku-untuk-instruksi-1827). Mulai 18,
tampilan boleh berbeda dari project lama **hanya** lewat divergensi yang tercatat (K31).

28 dikerjakan setelah 27 dengan format yang sama. Keputusan owner: K60–K61 di
[00 §13.5](00-aturan-global.md#135-keputusan-tambahan-2026-12-28-berlaku-untuk-instruksi-28).

29 dikerjakan setelah 28 dengan format yang sama. Keputusan owner: K62–K66 di
[00 §13.6](00-aturan-global.md#136-keputusan-tambahan-2026-12-28-berlaku-untuk-instruksi-29).

30 dikerjakan setelah 29 dengan format yang sama. Keputusan owner: K67–K69 di
[00 §13.7](00-aturan-global.md#137-keputusan-tambahan-2026-12-29-berlaku-untuk-instruksi-30).

31 dikerjakan setelah 30 dengan format yang sama. Keputusan owner: K70–K73 di
[00 §13.8](00-aturan-global.md#138-keputusan-tambahan-2026-12-29-berlaku-untuk-instruksi-31).

Ubah kolom **Status** di tabel ini menjadi `Selesai (<hash commit terakhir>)` setiap kali satu instruksi
selesai, lalu commit bersama tahap terakhir instruksi itu.

---

## Hubungan dengan Instruksi Lama

Instruksi lama ada di repo terpisah `khena-backend` (folder saudara monorepo ini):

| Instruksi lama | Lokasi | Status | Apa yang dibawa ke monorepo |
|---|---|---|---|
| *Checkout Storefront + Validasi Kode Promo + Pembayaran Midtrans* | `../khena-backend/issue.md` (lokal) | Selesai di repo lama (PR #105) | Alur bisnis checkout, Biteship, dan Midtrans. Dipakai ulang di **06**. Kode promo masuk **09** |
| **01** – *Auth Administrator Pindah ke Better Auth (Dua Instance: User & Admin)* | `../khena-backend/docs/instruksi/01-auth-admin-better-auth.md` | **Tidak dikerjakan di repo lama.** Owner memutuskan membangun ulang dari nol di monorepo | **Seluruh keputusan dan fakta terverifikasinya** diadopsi di **04**. Tabel perbandingan lengkap ada di 04 bagian 1 |

Karena itu penomoran instruksi monorepo **melanjutkan** dari 01: instruksi baru dimulai di **02**.
Nomor 00 adalah aturan global, bukan tugas.

Yang tetap sama dengan instruksi 01:

1. Format kerja: tahap berurutan, "Selesai jika", berhenti dan bertanya kalau kondisi tidak sesuai,
   dokumentasi diperbarui di akhir.
2. Dua instance better-auth yang **terpisah penuh** (secret, cookie, tabel, basePath, trustedOrigins).
3. Auth admin memakai cookie httpOnly + CSRF signed double submit yang terikat ke id sesi better-auth.
   **Tidak ada JWT** di mana pun (`@elysiajs/jwt` tidak dipasang).
4. Email administrator disimpan lowercase. Password admin di-hash dengan `Bun.password` (argon2id).
5. Endpoint better-auth ditutup dengan **whitelist di `hooks.before`**, bukan `disabledPaths`.
6. Handler better-auth dipasang dengan `.all("<path>/*", ..., { parse: "none" })`, bukan `.mount()`.
7. Pesan error API berbahasa Inggris dan huruf kecil. Komentar kode dan pesan commit berbahasa Indonesia.
8. Jangan pernah mencatat password, token, cookie, atau session id ke log.

Yang **berubah** dibanding aturan instruksi 01 (keputusan owner, 2026-12-09):

| Aturan 01 | Aturan monorepo |
|---|---|
| Model dilarang menjalankan `drizzle-kit` | Model **boleh** `db:generate` dan `db:migrate` ke database **lokal** (docker). Production tetap owner |
| Jangan commit apa pun | **Commit per tahap**, tanpa push. `docs/` boleh ikut di-commit |
| `NOT_FOUND` dan `CONFLICT` memakai HTTP 400 | `NOT_FOUND` → **404**, `CONFLICT` → **409** |
| Actor audit = email admin | Actor audit = **`<tipe>:<id>`** (mis. `admin:0193...`) |
| Hanya admin yang memakai CSRF | Sama. Endpoint publik dilindungi `SameSite=lax` + CORS + `parse: "json"` |

---

## Project Lama sebagai Referensi Bisnis

Monorepo ini **dibangun dari nol**. Project lama menjadi referensi proses bisnis. Sejak K20, kode
**presentation** lama boleh disalin untuk mencapai tampilan identik (K18); kode data/backend tidak:

| Project lama | Padanan di monorepo | Dokumen yang berguna |
|---|---|---|
| `../khena-backend` | `apps/backend` | `src/models/`, `src/services/`, `src/repositories/`, `src/controllers/` (docs lama tidak tersedia, K23) |
| `../khena-backpanel` | `apps/webadmin` | `src/pages/`, `src/components/`, `src/api/` (bentuk data yang dipakai UI) |
| `../khena-website` | `apps/webclient` | `app/`, `presentation/`, `domain/entities/`, `infrastructure/api/schemas/` |

Cara menyiapkan ketiganya sebagai folder saudara monorepo: [10 §1.1](10-fondasi-paritas-ui.md#11-siapkan-repo-lama).

Kalau instruksi monorepo dan project lama berbeda, **instruksi monorepo yang benar**. Jangan menyalin
pola lama yang tidak sesuai dengan aturan global (mis. layer `route → controller → service → repository`
tanpa domain, error 400 untuk not found, actor berupa email).

---

## Cara Bertanya ke Owner

Kalau menemukan hal yang tidak tercakup instruksi atau bertentangan dengan kondisi kode, **berhenti**
dan tulis pertanyaan dengan format:

```
[TANYA] <nomor instruksi>/<tahap>
Konteks : <apa yang sedang dikerjakan>
Masalah : <apa yang tidak sesuai / tidak jelas>
Opsi    : A) ...  B) ...
Saran   : <opsi yang disarankan + alasan singkat>
```

Jangan melanjutkan tahap tersebut sebelum ada jawaban. Tahap lain yang **tidak bergantung** boleh
dikerjakan sambil menunggu.
