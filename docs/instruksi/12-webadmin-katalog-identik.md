# 12 — Webadmin: Katalog Identik (Media, Categories, Color, Products, Collections)

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.
> Jangan mengubah backend dari instruksi ini, kecuali perbaikan bug kecil yang dilaporkan di pesan commit.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **11**.
- Pola yang dipakai ulang: "Cara kerja identik" [10 §0](10-fondasi-paritas-ui.md#cara-kerja-identik-100-di-seri-1017),
  pola modul webadmin [07 §3.1](07-webadmin.md#31-pola-per-modul-wajib-diikuti-semua-modul), harness parity [10 §1](10-fondasi-paritas-ui.md#1-tahap-1--repo-lama-dan-harness-screenshot-banding).
- Referensi lama: `../khena-backpanel/src/pages/{media,categories,color,products,collections}/`,
  `src/api/{media,categories,roomTypes,finishes,colors,careInstructions,collections,products}.ts`,
  `src/hooks/useRoomTypeOptions.ts`, `src/components/FilePreview.tsx`.
- Keputusan owner: K18, K19, K20, K22.

## 0. Ringkasan

| Route (lama = baru) | File lama yang disalin | Halaman baru (`apps/webadmin/src/presentation/pages/`) | Permission |
|---|---|---|---|
| `/media` | `media/*` | `media/` | `media.read` |
| `/categories`, `/categories/new`, `/categories/:id/edit` | `categories/*` | `categories/` | `category.read` (+ create/update) |
| `/color` | `color/*` | `color/` (folder `colors/` 07 dihapus) | `color.read` |
| `/products`, `/products/new`, `/products/:id`, `/products/:id/edit` | `products/*` | `products/` | `product.read` (+ create/update) |
| `/collections`, `/collections/new`, `/collections/:id`, `/collections/:id/edit` | `collections/*` | `collections/` | `collection.read` (+ create/update) |

Route 07 `/colors` me-redirect ke `/color`. Halaman 07 yang digantikan (CategoriesPage, CategoryFormModal,
ColorsPage, ColorFormModal, ProductsPage, ProductFormPage, ProductDetailPage, ImagesTab, VariantModals,
ProductInfoFields) **dihapus** setelah penggantinya lulus parity.

Lapisan data per modul (07 §3.1): port di `application/ports/<modul>.repository.port.ts`, use case di
`application/<modul>/`, adapter `infrastructure/repositories/http-<modul>.repository.ts`, hook di
`presentation/hooks/<modul>.ts`. **Semua** pemanggilan `@/api/*` lama diganti hook.

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- UI lama memasukkan berat dalam **kg**: halaman produk mengonversi `kg × 1000 → weightGrams` saat kirim dan
  `weightGrams / 1000` saat tampil (fungsi murni di `domain/catalog/weight.ts` + unit test tidak diwajibkan,
  cukup e2e).
- UI lama memakai `MediaPickerModal` (di folder `color/`) untuk memilih gambar di Color, Products, dan
  Collections. Pindahkan ke `presentation/components/media/MediaPickerModal.tsx` (lokasi bersama), isi tetap.
- Hex warna: backend menyimpan `#RRGGBB`; komponen lama `HexColorInput` bekerja tanpa `#`. Petakan di hook.

### Asumsi (konfirmasi ke owner kalau ragu)

- Kolom list yang di UI lama berisi placeholder karena backend lama tidak mengirim datanya (komentar di
  `ProductListItem` lama: harga/stok/collection) **diisi data asli** dari DTO baru kalau tersedia, tanpa
  mengubah tata letak. Kalau hasilnya membuat screenshot berbeda, fixture `old` diisi nilai yang sama
  (backpanel lama menampilkan apa pun yang dikirim API).

---

## 1. Tahap 1 — Media Library dan komponen media bersama

1. Salin `pages/media/*` → `presentation/pages/media/`. `MediaLibrary.tsx` memakai hook:
   `useMediaBrowse(path, filter)`, `useCreateFolder`, `useRenameFolder`, `useDeleteFolder`,
   `useUploadMedia` (otomatis memilih upload langsung atau multipart berdasarkan ukuran, sama dengan
   logika di `../khena-backpanel/src/api/media.ts`), `useUpdateMediaFile`, `useDeleteMediaFile`.
2. Upload multipart: use case `uploadMediaFile(repo, file, path, onProgress)` di `application/media/`
   (fungsi murni yang memecah file per `partSize` dari respons init, upload berurutan, `complete`; `abort`
   kalau gagal). `File`/`Blob` adalah tipe DOM: deklarasikan port `UploadSource` `{ name, type, size, slice(start,end): Promise<Uint8Array> }`
   supaya application tidak bergantung pada DOM (adapter membungkus `File`).
3. `FilePreview.tsx` dan `MediaPickerModal.tsx` di `presentation/components/media/`.
4. Event log: mutation memakai `meta.action` `media.folder.create`, `media.file.upload`, dst.

**Selesai jika:** `bun run verify` hijau; parity `media` lulus untuk: root kosong, folder berisi 2 folder +
3 file, modal detail file, modal folder baru. E2E `media.spec.ts`: buat folder, upload PNG, rename folder,
hapus file (sukses) dan upload `.txt` berganti nama `.png` (gagal, notifikasi error). Commit:
`feat(webadmin): media library identik backpanel`.

---

## 2. Tahap 2 — Categories

Salin `CategoriesList.tsx`, `CategoryEditor.tsx`, `categorySchema.ts`, dan `hooks/useRoomTypeOptions.ts`.

| Data UI lama | Sumber baru |
|---|---|
| Kartu statistik (Total, Published, Draft, Room Groups) | `GET /admin/categories/stats` |
| Filter Room Type | `GET /admin/room-types` |
| Buat room type baru dari editor (kalau UI lama punya) | `POST /admin/room-types` |
| `category` (nama) | `name` |
| `order` | `sortOrder` |

E2E `categories.spec.ts` 07 ditulis ulang untuk UI baru (route `/categories/new` bukan modal).

**Selesai jika:** `bun run verify` hijau; parity: list dengan 5 kategori di 2 room type, list kosong, filter
status aktif, editor create, editor edit, editor dengan error validasi; e2e categories hijau (sukses + gagal
slug duplikat). Commit: `feat(webadmin): halaman categories identik backpanel`.

---

## 3. Tahap 3 — Color

Salin `ColorList.tsx`, `ColorTile.tsx`, `ColorEditorModal.tsx`, `HexColorInput.tsx`, `MaterialTypeCard.tsx`,
`colorSchema.ts`, `finishSchema.ts`. "Material type" = finish (`/admin/finishes`). Swatch dipilih lewat
`MediaPickerModal` dan dikirim sebagai `swatchMediaId`.

**Selesai jika:** `bun run verify` hijau; parity: list berisi 2 finish + 4 warna, modal tambah warna, modal
edit warna dengan swatch, kartu finish kosong; e2e `colors.spec.ts`: tambah finish, tambah warna, hapus finish
yang dipakai (gagal 409, notifikasi). Commit: `feat(webadmin): halaman color identik backpanel`.

---

## 4. Tahap 4 — Products

File terbesar seri ini (`ProductEditor.tsx` ±1.500 baris). Salin **utuh** lalu ganti bagian data saja.

| File lama | Catatan adaptasi |
|---|---|
| `ProductsList.tsx` | Statistik dari `/admin/products/stats`; tombol export → `GET /admin/products/bulk` (unduh blob lewat adapter, nama file sama dengan lama); import → `ImportProductsModal` |
| `ImportProductsModal.tsx` | `POST /admin/products/bulk`, tampilkan hasil per baris seperti lama |
| `ProductDetail.tsx` | Detail + stok per varian (stok dari DTO varian) |
| `ProductEditor.tsx` + `productSchema.ts` | Tab `general`, `materials`, `dimension`, `media`. Body POST/PATCH dibentuk di **use case** `application/product/build-product-payload.ts` (fungsi murni: form values → body backend; termasuk konversi kg → gram, `variant` → `variants`, `productName` → `name`, `materialInformation` → `materials`, `lowStockAlert` → `minStockAlert`, uuid media). Validasi SKU varian diawali base SKU tetap di schema zod |
| `format.ts` | `presentation/pages/products/format.ts` |

Edit produk memakai PATCH dengan semantik varian 11 §5.2 (varian tanpa `id` = baru, hilang = dihapus).
Hapus produk memakai `modals.openConfirmModal` persis lama.

**Selesai jika:** `bun run verify` hijau; parity: list (10 produk, 2 halaman), list kosong, detail, editor
setiap tab (create), editor edit dengan 3 varian, modal import dengan hasil 1 sukses 1 gagal; e2e
`products.spec.ts` ditulis ulang: buat produk 2 varian dengan gambar dari media library (sukses), SKU varian
tidak diawali base SKU (gagal), edit hapus satu varian, export CSV terunduh. Commit:
`feat(webadmin): halaman products identik backpanel`.

---

## 5. Tahap 5 — Collections

Salin `CollectionsList.tsx`, `CollectionDetail.tsx`, `CollectionEditor.tsx`, `collectionSchema.ts`.
Pemilih anggota memakai daftar varian (cari via `GET /admin/products?search=` lalu varian dari detail, atau
endpoint yang dipakai lama — ikuti pemanggilan di `CollectionEditor.tsx`; kalau backend 11 belum menyediakan
endpoint pencarian varian yang dibutuhkan, tambahkan `GET /admin/variants?search=` (permission `product.read`)
sebagai perbaikan kecil backend di tahap ini dan sebut di pesan commit).

**Selesai jika:** `bun run verify` hijau; parity: list, list kosong, detail dengan 4 item, editor create,
editor edit; e2e `collections.spec.ts`: buat collection 2 varian dengan cover, ubah urutan, hapus. Commit:
`feat(webadmin): halaman collections identik backpanel`.

---

## 6. Tahap 6 — Bersih-bersih

1. Hapus file halaman 07 yang sudah digantikan dan hook/use case yang tidak dipakai lagi.
2. `bun run test:e2e` webadmin seluruhnya hijau (spec auth/rbac/logging/orders tetap jalan).
3. `bun run parity` seluruhnya hijau.

**Selesai jika:** ketiga perintah di atas plus `bun run verify` hijau; status 12 di README diperbarui.
Commit: `refactor(webadmin): hapus halaman katalog lama 07`.

## 7. Checklist pengujian manual

- [ ] Bandingkan berdampingan `/products/new` lama (mock) dan baru: urutan tab, label field, placeholder, tombol.
- [ ] Upload gambar 20 MB di Media Library menampilkan progress dan selesai.
- [ ] Admin tanpa `product.create` tidak melihat tombol "Add Product" (atau label lama).

## 8. Di Luar Scope (JANGAN dikerjakan)

- Halaman Stocks (13), Orders (15), Settings (16).
- Mengubah perilaku backend selain endpoint pencarian varian (tahap 5) bila diperlukan.
