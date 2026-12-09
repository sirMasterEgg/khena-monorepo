# 09 — Roadmap Fase Lanjutan (Rencana, BELUM untuk Dikerjakan)

> Dokumen ini **bukan** instruksi kerja. Isinya daftar modul project lama yang sengaja ditunda dari
> MVP (keputusan owner K3), urutan yang disarankan, dan aturan adaptasinya ke monorepo.
> **Jangan mengerjakan apa pun dari dokumen ini** sampai owner menulis instruksi bernomor (10, 11, …)
> memakai [template di bagian 3](#3-template-instruksi-baru).

## Hubungan dengan Instruksi Sebelumnya

- Semua modul di bawah dibangun **di atas** hasil 02–08 dan wajib mematuhi [00](00-aturan-global.md).
- Sumber proses bisnis tetap project lama: `../khena-backend/docs/`, `../khena-backpanel/src/pages/`,
  `../khena-website/app/`.

---

## 1. Daftar Modul

Urutan disarankan dari atas ke bawah. Kolom "Bergantung" menyebut instruksi/modul yang harus selesai dulu.

| Usulan no. | Modul | App | Bergantung | Referensi lama |
|---|---|---|---|---|
| 10 | **Kode promo / diskon** (`percentage`, `fixed_amount`, `free_shipping`; sasaran semua produk, produk, kategori, customer, order ≥ Rp10 jt) + validasi di checkout | backend, webadmin, webclient | 06 | `07-alur-bisnis.md` "Diskon dan Promo", `06-api-publik.md` "Promo", `issue.md` |
| 11 | **Customer & segmen** (vip, loyal, new, regular) + penautan `auth_users` ↔ `customers` saat checkout + `totalOrder`/`lifetimeValue` | backend, webadmin | 06 | `03-autentikasi.md` "User dan Customer", `07-alur-bisnis.md` "Customer" |
| 12 | **Wishlist** | backend, webclient | 05, 04 | `06-api-publik.md` "Wishlist" |
| 13 | **Lupa password & email** (mailer, reset password user, opsional verifikasi email) | backend, webclient | 04 | `03-autentikasi.md` (endpoint reset), `src/utils/mailer.ts` |
| 14 | **Katalog lanjutan**: room type, finish (warna → finish), collection (anggota = varian), care instruction | backend, webadmin, webclient | 05 | `04-database.md` "Relasi Katalog", `08-media-dan-konten.md` |
| 15 | **Media library** (folder, browse, upload multipart s/d 500 MB, pindah objek) | backend, webadmin | 05 | `08-media-dan-konten.md` "Media Library" |
| 16 | **CMS halaman** (`pages` page+section JSON, mekanisme `@file:<key>`, konten beranda dinamis di webclient) | backend, webadmin, webclient | 15 | `08-media-dan-konten.md` "CMS Halaman" |
| 17 | **Supplier & purchase order** (draft → ordered → received menambah stok) | backend, webadmin | 05 | `07-alur-bisnis.md` "Purchase Order" |
| 18 | **POS & order sales manual** (channel `pos`, `order_sales`, invoice `POS-`/`SO-`), packing item, jadwal delivery | backend, webadmin | 06, 11 | `07-alur-bisnis.md` "Channel Penjualan", "Delivery" |
| 19 | **Marketplace** (channel `marketplace`, import CSV) + export/import CSV katalog & stok | backend, webadmin | 18 | `07-alur-bisnis.md`, CSV contoh di `../*.csv` |
| 20 | **Karier & form kontak** (department, employment type, job, applicant + CV, inquiry + lampiran) | backend, webadmin, webclient | 15 | `06-api-publik.md` "Form Kontak", "Karier" |
| 21 | **Dashboard statistik** (pendapatan, order, produk terlaris, stok menipis) | backend, webadmin | 06, 18 | `07-alur-bisnis.md` "Dashboard" |
| 22 | **Operasional**: CI (GitHub Actions: `bun run verify` + e2e), Dockerfile per app, deploy, rotasi & pengiriman file log, backup DB, rate limit terdistribusi | root | semua | `02-setup.md`, `09-catatan-dan-temuan.md` |

---

## 2. Aturan Adaptasi dari Project Lama

Saat menulis instruksi untuk modul di atas, perhatikan perbedaan berikut dengan kode lama:

| Kode lama | Wajib di monorepo |
|---|---|
| `applicants`, `inquiries`, `external_attachments`, `wishlists`, `role_permissions` di-**hard delete** | **Soft delete** + kolom audit (00 §5). Untuk wishlist: unik parsial `(user_id, product_id)` where not deleted |
| Endpoint baca admin tanpa autentikasi | Semua `/api/admin/*` wajib `requirePermission` |
| `GET /admin/products/:id` memuat harga modal tanpa kontrol | Harga modal (`capital_price`, modul 17) hanya untuk permission khusus (mis. `product.read_cost`) |
| Status data tidak ditemukan/duplikat → 400 | 404 / 409 (00 §4.2) |
| Actor = email, `AsyncLocalStorage` | `<tipe>:<id>` lewat `ActionContext` (00 §6) |
| Stok dipotong tanpa lock | `lockForUpdate` varian di dalam UoW (pola 06 §3.2) |
| Angka `used` promo menghitung order `cancelled` | Tentukan ke owner: konsisten dengan validasi (tidak menghitung cancelled) |
| Log hanya request, level `warn` di production | Log `request` + `action` + `client`, level `info` (00 §7) |
| Permission baru tidak otomatis masuk role | Tetap sama, **kecuali** role sistem Owner (seeder menambahkannya) |

Setiap modul baru **wajib** menambah kode permission ke `PERMISSION_REGISTRY` (`@khena/shared`) tanpa
mengubah kode yang sudah ada.

---

## 3. Template Instruksi Baru

Instruksi 10 dan seterusnya **wajib** memakai kerangka ini supaya serinya tetap berkesinambungan
(sama dengan format 01–08):

````markdown
# NN — <Judul>

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: ...
- Pola yang dipakai ulang (tautkan bagian spesifik, mis. 03 §6, 05 §2): ...
- Referensi bisnis lama: ...
- Keputusan owner yang berlaku (K..): ...

## 0. Ringkasan

Tabel perbedaan dengan project lama, diagram (mermaid) bila perlu, daftar endpoint/halaman.

### Keputusan yang sudah disepakati (dari owner, jangan diubah)
### Asumsi (konfirmasi ke owner kalau ragu)

## 1. Tahap 1 — ...
... langkah konkret, path file, potongan kode untuk bagian yang rawan salah ...

**Selesai jika:** <perintah verifikasi + hasil yang diharapkan>. Commit: `<type>(<scope>): <deskripsi>`.

## N. Checklist pengujian manual

## N+1. Di Luar Scope (JANGAN dikerjakan)
````

Setelah instruksi baru ditulis, tambahkan barisnya ke tabel di [README](README.md) dan, kalau ada
keputusan owner baru, tambahkan ke [00 §13](00-aturan-global.md#13-log-keputusan-owner) dengan nomor K
berikutnya dan tanggalnya.
