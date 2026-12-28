# 27 — Akses, Cache Storefront, Pesan Error Form, dan Teks UI

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

> **Catatan (2026-12-28):** tahap 2 dan 3 (revalidasi on-demand, K53) **dibatalkan** oleh
> [28](28-hapus-revalidate-storefront.md) (K60, K61). Tahap 1, 4, dan 5 tetap berlaku.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **26** (dan 22 untuk `PlaceholderPage`/Go Back).
- Sumber: uji browser owner 2026-12-11 (nomor temuan sama dengan 25 dan 26).
- Pola yang dipakai ulang: RBAC + `IfCan` + plugin `requirePermission` [04](04-backend-auth-rbac.md),
  cache fetch webclient (`revalidateSeconds` + `tags`) [17](17-webclient-identik.md), port layanan luar dengan
  `fetch` (pola instruksi 23), divergensi parity [18 §1](18-storefront-jujur-katalog-data-situs.md#1-tahap-1--harness-parity-divergensi-dan-baseline-regresi).
- `apps/webclient` memakai Next.js 16: **baca** `apps/webclient/AGENTS.md` dan dokumentasi `revalidateTag` /
  Route Handler di `apps/webclient/node_modules/next/dist/docs/` sebelum tahap 3.
- Keputusan owner: K19, K50, **K53, K54** ([00 §13.3](00-aturan-global.md#133-keputusan-tambahan-2026-12-11-berlaku-untuk-instruksi-1827)).

## 0. Ringkasan

| # | Temuan | Tahap |
|---|---|---|
| 8 | Admin dengan role terbatas tetap melihat tombol aksi (Add Category, menu baris, Quick Actions dashboard); halaman Categories memanggil `/admin/room-types` → 403 sehingga filter Room Type kosong | 1 |
| 9 | Halaman Forbidden menampilkan "Coming soon — This page is being prepared…" | 1 |
| 14 | Perubahan di admin baru tampil di storefront setelah sampai ±5 menit (`revalidate` 300 detik) | 2–3 |
| 15 | Checkout: pesan "This promo code doesn't exist." dan "Enter a valid email address" tetap tampil setelah field dikosongkan/diperbaiki | 4 |
| 17 | Teks campur Indonesia/Inggris, subjudul salah, label tombol menyesatkan, jamak salah, kartu Deliveries terpotong | 5 |
| - | Log client webadmin sebelum uji: `ReferenceError: useEffect is not defined` di /products, /collections, /categories | 5 |

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K53:** storefront diperbarui **on-demand**: setelah perubahan admin yang memengaruhi storefront, backend memanggil
  `POST <webclient>/api/revalidate` dengan secret bersama; webclient memanggil `revalidateTag` untuk tag terkait.
  Cache 300 detik tetap ada sebagai cadangan. Gagal memanggil webclient **tidak** menggagalkan aksi admin (dicatat log).
- **K54:** **semua** teks UI webadmin dan webclient berbahasa Inggris (K19), termasuk teks yang dulu disalin apa adanya
  dari app lama dalam bahasa Indonesia. Perbedaan dengan app lama dicatat sebagai divergensi K50.

---

## 1. Tahap 1 — Tampilan sesuai permission dan halaman Forbidden (#8, #9)

1. **Audit tombol aksi.** Untuk setiap halaman di `apps/webadmin/src/presentation/pages`, setiap tombol/menu yang
   memicu create/update/delete/export/import dibungkus `IfCan` dengan permission endpoint-nya. Mulai dari temuan:
   Categories (`Add Category`, menu baris), Dashboard `QuickActionsCard` (tiap aksi disaring permission tujuan; kartu
   disembunyikan kalau tidak ada aksi tersisa), lalu semua halaman list lain. Buat tabel kerja di body commit
   (halaman → tombol → permission).
2. **Room types untuk Categories.** Tambah macro `requireAnyPermission: PermissionCode[]` di
   `admin-session.plugin.ts` (pola `requirePermission`; 403 kalau tidak punya satu pun). `GET /api/admin/room-types`
   memakai `requireAnyPermission: ["room_type.read", "category.read"]` (form kategori butuh daftar room type).
   Endpoint tulis room type tetap `room_type.*`. Test backend: role hanya `category.read` → 200 list, 403 create.
3. **Forbidden (#9).** `ForbiddenPage.tsx` tidak lagi memakai isi "Coming soon": judul `Access denied`, teks
   `You don't have permission to view this page. Contact an owner if you need access.`, tombol Go Back (perilaku 22).
   `NotFoundPage`: judul `Page not found`, teks `The page you are looking for doesn't exist.`, tombol Go Back. Gaya
   kartu sama dengan `ComingSoonPanel` (ilustrasi + teks + tombol). Parity: kalau ada spec yang memotret Forbidden/404,
   pindahkan ke regresi (K50).
4. E2E `rbac.spec.ts`: role hanya `category.read` → tidak melihat `Add Category` maupun menu aksi baris, filter Room
   Type berisi data; Quick Actions dashboard hanya berisi aksi yang diizinkan; buka URL tanpa izin → teks `Access denied`.

**Selesai jika:** `bun run verify` hijau; e2e webadmin hijau; `bun run parity` penuh hijau. Commit:
`fix(webadmin): sembunyikan aksi tanpa izin dan perjelas halaman forbidden`.

---

## 2. Tahap 2 — Webclient: endpoint revalidasi (K53)

1. Env webclient (server-only, **bukan** `NEXT_PUBLIC_`): `REVALIDATE_SECRET` (wajib di production, minimal 32
   karakter; validasi di `infrastructure/config/env.ts` mengikuti pola K47 di instruksi 24). Perbarui `.env.example`.
2. Route Handler `src/app/api/revalidate/route.ts` (POST):
   - Header `X-Revalidate-Secret` dibandingkan dengan `crypto.timingSafeEqual`; salah/kosong → 401 JSON `{ ok: false }`.
   - Body `{ tags: string[] }` (1–50 tag, tiap tag ≤ 200 karakter, hanya `[a-z0-9:_-]`); tidak valid → 400.
   - Panggil `revalidateTag` untuk setiap tag sesuai API Next 16 yang terpasang (cek signature di docs; kalau butuh
     argumen profil, gunakan yang direkomendasikan docs untuk invalidasi segera). Respons `{ ok: true, revalidated: n }`.
   - Jangan mencatat secret. `console.error` hanya untuk kegagalan (K30).
3. Daftar tag yang sudah dipakai repositori webclient (jangan diubah namanya): `products`, `products:detail`,
   `products:detail:<sku|id>`, `products:related:<sku>`, `categories`, `collections`, `navigation`, `careers`,
   `pages:<page>`. Pastikan setiap fetch publik yang bisa berubah dari admin memakai salah satu tag ini; tambahkan tag
   yang hilang.
4. E2E/test: request tanpa secret → 401; dengan secret → 200 (Playwright `request` ke webclient e2e; secret e2e di
   konfigurasi playwright webclient, nilai dummy).

**Selesai jika:** `bun run verify` hijau; e2e webclient hijau. Commit: `feat(webclient): endpoint revalidasi cache on-demand`.

---

## 3. Tahap 3 — Backend: memicu revalidasi setelah perubahan admin (K53)

1. Port `application/ports/storefront-cache.port.ts`: `interface StorefrontCache { invalidate(tags: string[]): void }`
   (sinkron dari sisi pemanggil; adapter menjalankan request di latar belakang).
2. Adapter `infrastructure/storefront/http-storefront-cache.ts`: `fetch(POST ${STOREFRONT_REVALIDATE_URL})` dengan
   header secret, timeout 5 detik, **tanpa** `await` di jalur use case; kegagalan → `logger.warn({ type: "system",
   event: "storefront.revalidate_failed", status })` tanpa secret. Tag digabung per tick (`queueMicrotask`) supaya
   satu aksi bulk tidak membuat puluhan request. Adapter `NoopStorefrontCache` dipakai kalau env tidak diisi
   (development/test), dengan satu log info saat start.
3. Env backend: `STOREFRONT_REVALIDATE_URL` (mis. `http://localhost:3000/api/revalidate`) dan
   `STOREFRONT_REVALIDATE_SECRET`; production wajib keduanya (pola validasi config instruksi 23). `.env.example`.
4. Panggil `invalidate` **setelah** transaksi commit di use case admin berikut (cari semua use case tulis di modul):

   | Modul | Tag |
   |---|---|
   | Produk, varian, gambar produk, care instruction, warna/finish, stok (adjust, CSV, PO received, order offline, pembatalan) | `products`, `products:detail`, `collections` |
   | Kategori, room type | `categories`, `navigation`, `products` |
   | Collection | `collections`, `navigation`, `products` |
   | CMS pages | `pages:<page>` |
   | Jobs | `careers` |

   Checkout/webhook publik **tidak** memanggil (stok online cukup lewat cadangan 300 detik; checkout memvalidasi stok sendiri).
5. Test: use case tulis memanggil `invalidate` dengan tag yang benar setelah commit, dan tidak memanggil saat gagal
   (fake `StorefrontCache`); adapter: header secret dikirim, error jaringan tidak melempar.
6. Uji manual (dicatat di checklist): ubah nama koleksi di admin → `/collections` storefront langsung berubah setelah refresh.

**Selesai jika:** `bun run verify` hijau; e2e webadmin + webclient hijau. Commit:
`feat(backend): revalidasi storefront setelah perubahan admin`.

---

## 4. Tahap 4 — Pesan error form checkout yang basi (#15)

1. `promo-code-field.tsx`: error promo dihapus saat isi field berubah (termasuk dikosongkan).
2. Form checkout dan form lain di webclient yang memakai `react-hook-form`: set `reValidateMode: "onChange"` (default
   library, pastikan tidak ditimpa) dan `mode` yang membuat error hilang begitu field valid. Cari semua `useForm(` di
   `apps/webclient/src/presentation` dan seragamkan.
3. E2E `e2e/checkout-promo.spec.ts`: kode salah → pesan tampil → kosongkan field → pesan hilang.
   `e2e/checkout-errors.spec.ts`: email invalid → error → perbaiki → error hilang tanpa submit ulang.

**Selesai jika:** `bun run verify` hijau; e2e webclient hijau; parity checkout hijau. Commit:
`fix(webclient): pesan error form hilang setelah field diperbaiki`.

---

## 5. Tahap 5 — Teks UI, jamak, tata letak Deliveries, dan error `useEffect` (#17)

1. **Bahasa (K54).** Cari teks UI berbahasa Indonesia di `apps/webadmin/src/presentation` dan `apps/webclient/src/presentation`
   (string di JSX, `notify.*`, `modals.openConfirmModal`, `toast(`, label, placeholder, pesan zod), **bukan** komentar.
   Contoh yang sudah ditemukan: `Hapus …? Tindakan ini tidak bisa dibatalkan`, `Folder di-rename`,
   `Jadwal pengiriman tersimpan`, `Belum ada material type…`, petunjuk `ReplyComposer` ("Balasan dikirim di luar
   sistem ini…"), notifikasi `Ditandai sudah dibalas`. Terjemahkan ke Inggris yang natural dan konsisten dengan teks
   lain di app (mis. `Delete …? This action cannot be undone.`). Bantuan pencarian:
   `grep -rnE "\"[^\"]*\b(yang|tidak|dan|belum|sudah|berhasil|gagal|hapus|simpan|tersimpan|di-)\b[^\"]*\"" apps/webadmin/src/presentation apps/webclient/src/presentation`.
   Kumpulkan daftar teks lama → baru di body commit.
2. **Teks salah konteks.**
   - Edit Category: subjudul `Create a new categories…` → mode edit `Update this category's details and visibility.`
     (mode create tetap tetapi perbaiki tata bahasa `Create a new category…`).
   - `ReplyComposer`: label tombol `Mark as replied` (belum dibalas) / `Replied` (sudah).
   - Jamak: webclient `1 Pieces` → `1 Piece` (dan `n Pieces` untuk n ≠ 1) di semua tempat yang menghitung piece
     (cari `Pieces`); aria-label keranjang `Cart, 1 item` / `Cart, 3 items`. Buat helper `pluralize(n, singular, plural)`
     di `presentation/lib/format.ts` masing-masing app bila dipakai lebih dari sekali.
3. **Kartu Deliveries terpotong** ("Q…", "#W…"): kartu di tampilan mingguan menampilkan nama pembeli dan nomor invoice
   lengkap (wrap ke dua baris atau tooltip `title` berisi teks lengkap; pilih wrap kecuali merusak tinggi baris kalender).
4. **Parity (K50).** Setiap teks yang berubah dan muncul di screenshot parity → `OLD_APP_PATCHES` `kind: "replace"`
   dengan teks lama persis. Elemen yang berubah tata letaknya (Deliveries) → mask sel terkait atau regresi.
5. **`useEffect is not defined`.** Cek `ProductsList`/`CollectionsList`/`CategoriesList` (dan file yang mereka impor)
   untuk pemakaian hook tanpa import. Kalau tidak ditemukan dan tidak bisa direproduksi (`bun run --cwd apps/webadmin build`
   + buka ketiga halaman), catat di body commit sebagai "tidak bisa direproduksi, kemungkinan HMR sesaat". Jangan
   menambah perubahan spekulatif.
6. E2E: perbarui selector yang memakai teks lama (00 §8.2); tambah assert jamak `1 Piece`.

**Selesai jika:** `bun run verify` hijau; seluruh e2e webadmin + webclient hijau; `bun run parity` penuh hijau.
Perbarui status 27 di README. Commit: `fix(root): teks ui berbahasa inggris dan perbaikan tata letak kecil`.

## 6. Checklist pengujian manual

- [ ] Admin dengan role hanya `category.read` tidak melihat tombol tulis apa pun di Categories maupun Dashboard.
- [ ] URL tanpa izin menampilkan `Access denied`.
- [ ] Ubah produk/koleksi/CMS di admin → storefront berubah pada refresh berikutnya (tanpa menunggu 5 menit).
- [ ] Matikan webclient lalu ubah produk di admin → aksi admin tetap sukses, log `storefront.revalidate_failed`.
- [ ] Tidak ada teks UI berbahasa Indonesia di webadmin maupun webclient.

## 7. Di Luar Scope (JANGAN dikerjakan)

- Revalidasi dari checkout/webhook publik, CDN/edge cache di luar Next.
- Internationalization (multi-bahasa).
- Mengubah nama tag cache yang sudah ada.
