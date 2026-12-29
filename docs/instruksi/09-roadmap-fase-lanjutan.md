# 09 — Roadmap Fase Lanjutan (Rencana, BELUM untuk Dikerjakan)

> Dokumen ini **bukan** instruksi kerja. Sejak 2026-12-10 hampir semua modul di sini sudah dijadikan
> instruksi bernomor **10–31** (keputusan owner K18–K73). Yang tersisa ada di [§1.2](#12-masih-rencana).
> **Jangan mengerjakan apa pun dari dokumen ini** sampai owner menulis instruksi bernomor (32, …)
> memakai [template di bagian 3](#3-template-instruksi-baru).
>
> Kolom "Usulan no." di bawah adalah nomor usulan, **bukan** nomor instruksi.

## Hubungan dengan Instruksi Sebelumnya

- Semua modul dibangun **di atas** hasil 02–31 dan wajib mematuhi [00](00-aturan-global.md).
- Sumber proses bisnis: **kode** `../khena-backend/src/`, `../khena-backpanel/src/`, `../khena-website/`
  (docs lama tidak tersedia, K23).

---

## 1. Daftar Modul

### 1.1 Sudah dijadikan instruksi

| Usulan lama | Modul | Instruksi |
|---|---|---|
| 10 | Kode promo / diskon | [14](14-customer-diskon.md) |
| 11 | Customer & segmen | [14](14-customer-diskon.md) |
| 12 | Wishlist | [17](17-webclient-identik.md) |
| 13 | Lupa password & email (mailer) | [17](17-webclient-identik.md) |
| 14 | Katalog lanjutan: room type, finish, collection, care instruction | [11](11-backend-katalog-lanjutan-media.md), [12](12-webadmin-katalog-identik.md) |
| 15 | Media library | [11](11-backend-katalog-lanjutan-media.md), [12](12-webadmin-katalog-identik.md) |
| 16 | CMS halaman | [16](16-cms-karier-pesan-dashboard.md), [17](17-webclient-identik.md) |
| 17 | Supplier & purchase order | [13](13-stok-supplier-purchase-order.md) |
| 18 | POS, order sales, packing, delivery | [15](15-order-lanjutan.md) |
| 19 | Marketplace + CSV | [15](15-order-lanjutan.md) (CSV katalog di [11](11-backend-katalog-lanjutan-media.md), CSV stok di [13](13-stok-supplier-purchase-order.md)) |
| 20 | Karier & form kontak | [16](16-cms-karier-pesan-dashboard.md), [17](17-webclient-identik.md) |
| 21 | Dashboard statistik | [16](16-cms-karier-pesan-dashboard.md) |
| 19 (sebagian) | Diskon sasaran `vip_customer` / `newsletter_subscribers` | [21](21-diskon-vip-newsletter.md) |
| - | Notifikasi admin realtime (satu instance) | [20](20-notifikasi-admin-realtime.md) |
| - | Settings satu menu, Profile admin | [19](19-settings-profile-admin.md) |
| - | Katalog PDF dinamis, data kontak storefront | [18](18-storefront-jujur-katalog-data-situs.md) |
| - | Beranda admin, Go Back, Send email, duplikat produk, alt text hero | [22](22-webadmin-tombol-mati-duplikat-alt-hero.md) |
| 25 | Pengiriman email production (Resend utama, Mailtrap alternatif, console di development) | [23](23-email-resend-mailtrap.md) |
| - | Email konfirmasi order, env WhatsApp production, ganti password user | [24](24-email-order-env-whatsapp-ganti-password.md) |
| - | Perbaikan hasil uji browser 2026-12-11 (katalog, order, akses, cache, teks) | [25](25-perbaikan-katalog-admin.md), [26](26-perbaikan-order-dan-data-tampilan.md), [27](27-akses-cache-form-dan-teks.md) |
| - | Hapus sistem revalidate, storefront tanpa cache data | [28](28-hapus-revalidate-storefront.md) |
| - | Cloudflare Turnstile di form storefront dan login webadmin | [29](29-turnstile-form-webclient.md) |
| - | Bucket privat untuk CV dan lampiran pesan | [30](30-bucket-privat-file-pengunjung.md) |
| - | Upload admin sampai 500 MB dan pemeriksaan magic byte | [31](31-upload-admin-500mb-magic-byte.md) |

### 1.2 Masih rencana

| Usulan no. | Modul | App | Bergantung | Catatan |
|---|---|---|---|---|
| 18 | **Operasional**: CI (GitHub Actions: `bun run verify` + e2e + parity), Dockerfile per app, deploy, rotasi & pengiriman file log, backup DB, rate limit terdistribusi, proxy yang tidak mem-buffer SSE (`X-Accel-Buffering: no`), failover/antrean email | root, backend | 27 | `khena-backend/README.md` |
| 26 | **Waitlist** produk habis (K33): simpan permintaan, kirim email saat stok kembali (port `Mailer`, instruksi 23) | backend, webclient, webadmin | 27 | Tombol sekarang "Sold Out" nonaktif |
| 19 (sisa) | Isi nyata tab Settings General/Payments/Integrations/Shipping & Returns (K22, K36) | backend, webadmin | 27 | `khena-backpanel/src/router.tsx` (PlaceholderPage) |
| 27 | Notifikasi multi-instance (Postgres `LISTEN/NOTIFY` menggantikan hub di memori), email/push notifikasi | backend | 18 (operasional) | Port `NotificationPublisher`/`NotificationSubscriber` dari 20 |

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
| Angka `used` promo menghitung order `cancelled` | Tidak menghitung order `cancelled`, konsisten dengan validasi (diatur di 14 §2) |
| Log hanya request, level `warn` di production | Log `request` + `action` + `client`, level `info` (00 §7) |
| Permission baru tidak otomatis masuk role | Tetap sama, **kecuali** role sistem Owner (seeder menambahkannya) |

Setiap modul baru **wajib** menambah kode permission ke `PERMISSION_REGISTRY` (`@khena/shared`) tanpa
mengubah kode yang sudah ada.

---

## 3. Template Instruksi Baru

Instruksi 18 dan seterusnya **wajib** memakai kerangka ini supaya serinya tetap berkesinambungan
(sama dengan format 01–17):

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
