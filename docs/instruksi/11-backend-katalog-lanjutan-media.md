# 11 — Backend: Katalog Lanjutan & Media Library

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **10**.
- Pola yang dipakai ulang: modul lengkap kategori [05 §2](05-backend-katalog-media.md#2-tahap-2--modul-kategori-contoh-lengkap),
  produk/varian/stok [05 §4](05-backend-katalog-media.md#4-tahap-4--produk-varian-stok), upload
  [05 §5](05-backend-katalog-media.md#5-tahap-5--gambar-produk), read model publik
  [05 §6](05-backend-katalog-media.md#6-tahap-6--api-publik-katalog), UoW dan `lockForUpdate` [06 §3.2](06-backend-checkout-order.md#32-ordercheckoutcreate--checkoutusecase).
- Referensi bisnis lama (K23, baca kodenya):
  - Model: `../khena-backend/src/models/{media,folder,room-type,category,finish,color,care-instruction,collection,product}.model.ts`
  - Aturan: `../khena-backend/src/services/{media,file,room-type,category,finish,color,care-instruction,collection,product,public-product,public-category,public-collection}.service.ts`
  - Bentuk data yang dipakai UI admin: `../khena-backpanel/src/api/{media,roomTypes,categories,finishes,colors,careInstructions,collections,products}.ts`
  - Bentuk data yang dipakai storefront: `../khena-website/infrastructure/api/schemas/*.ts`
- Keputusan owner yang berlaku: K9, K11, **K21** (boleh memperluas modul katalog), K23, K28.

## 0. Ringkasan

```mermaid
erDiagram
  folders ||--o{ folders : "sub folder"
  folders ||--o{ media : berisi
  room_types ||--o{ categories : mengelompokkan
  finishes ||--o{ colors : "material type"
  media |o--o{ colors : swatch
  categories ||--o{ products : memiliki
  products ||--|{ product_variants : varian
  products ||--o{ product_media : showcase
  media ||--o{ product_media : file
  products ||--o{ product_care_instructions : perawatan
  care_instructions ||--o{ product_care_instructions : ""
  product_variants ||--o{ product_images : "gambar varian"
  media |o--o{ product_images : file
  collections ||--o{ collection_items : anggota
  product_variants ||--o{ collection_items : ""
```

Perbedaan dengan MVP 05 yang **dicabut** oleh instruksi ini (K21):

| 05 (MVP) | Sekarang (ikut lama) |
|---|---|
| Kategori tanpa room type | `categories.room_type_id` **wajib** |
| Warna tanpa finish/swatch | `colors.finish_id`, `swatch_media_id`, `notes` |
| Upload gambar langsung ke produk | Gambar dipilih dari **media library**; endpoint upload langsung 05 §5 tetap hidup (dipakai e2e lama) tetapi UI baru memakai media |
| Dimensi `length/width/height_cm` + `weight_grams` | Dimensi produk **dan** kardus (width, depth, height cm; weight) + gambar dimensi masing-masing |
| `price` + `compare_at_price` | Tambah `discount_percent`, `capital_price`, `marketplace_price`. `price` tetap harga **yang dibayar** (sama dengan lama) |
| Identitas produk storefront = `slug` | Endpoint publik detail menerima **base SKU** (lama) atau slug |
| Tanpa collection / care instruction | Ada |

Yang **tetap**: stok ledger `stock_movements`, soft delete + audit di semua tabel baru, envelope, 404/409,
validasi tipe file dari isi (`file-type`), nama objek UUID v7.

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- Nama kolom mengikuti konvensi monorepo (snake_case Inggris, `name` bukan `category`, `sort_order` bukan
  `order`). DTO memakai nama monorepo; webadmin/webclient yang memetakan ke nama field UI lama (12, 17).
- Berat disimpan **gram** (`*_weight_grams`). UI lama memasukkan kg → konversi di webadmin (12).
- Ongkir checkout memakai `box_weight_grams` kalau ada, kalau tidak `weight_grams` (ubah adapter/use case
  ongkir 06 di tahap 5).
- `compare_at_price` **tidak diisi manual lagi**: dihitung backend saat simpan varian:
  `discountPercent > 0 ? Math.round(price * 100 / (100 - discountPercent)) : null` (sama dengan
  `grossUpPrice` lama di `../khena-backend/src/services/public/product-summary.mapper.ts`). Input
  `compareAtPrice` di endpoint 05 diabaikan dan dihapus dari skema body.

### Asumsi (konfirmasi ke owner kalau ragu)

- Data dev yang sudah ada boleh di-backfill (kategori lama → room type "General"). Production dimigrasi owner.

---

## 1. Tahap 1 — DTO, enum, permission, port storage

### 1.1 `@khena/shared`

| File | Tambahan |
|---|---|
| `permissions.ts` | `room_type: ["create","read","update","delete"]`, `finish: ["create","read","update","delete"]`, `collection: ["create","read","update","delete"]`, `media: ["create","read","update","delete"]`, `care_instruction: ["read"]` |
| `enums.ts` | `PRODUCT_STATUSES` tambah `"scheduled"` (urutan: draft, published, scheduled, archived). `COLLECTION_STATUSES = ["draft","published"]`. `MEDIA_TYPES = ["image","video","audio","document"]`. `MEDIA_STATUSES = ["pending","ready"]` |
| `dto/media.ts` (baru) | `FolderDto`, `MediaFileDto` (id, folderId, name, originalName, type, mimeType, extension, sizeBytes, width, height, altText, status, url, path folder, audit), `MediaBrowseDto` (`{ path, breadcrumb: { id, name, path }[], folders: FolderDto[], files: MediaFileDto[] }`), DTO multipart init/part/complete |
| `dto/catalog.ts` | `RoomTypeDto`, `FinishDto`, `CareInstructionDto`, `CollectionDto`, `CollectionDetailDto` (dengan item varian), `CategoryDto` + `roomType: { id, name }` + `productCount`, `ColorDto` + `finish`, `swatch: MediaFileDto \| null`, `notes`. `AdminProductDetailDto` + `productDimension`/`boxDimension` (`{ widthCm, depthCm, heightCm, weightGrams, media: MediaFileDto \| null }`), `careInstructions`, `media: MediaFileDto[]`, `minStockAlert`. `AdminVariantDto` + `discountPercent`, `capitalPrice`, `marketplacePrice`, `images: MediaFileDto[]`. `*StatsDto` untuk endpoint stats (2.x) |

Nama field DTO mengikuti monorepo. Bandingkan dengan tipe lama di `../khena-backpanel/src/api/*.ts`: setiap
field lama **harus** bisa diisi dari DTO baru (boleh beda nama). Tulis tabel pemetaannya sebagai komentar JSDoc
di atas DTO, mis. `/** Lama: detailProductSku → sku */`.

Jangan menghapus field DTO yang sudah dipakai webclient/webadmin; tandai `@deprecated` kalau digantikan.

### 1.2 Port storage

Perluas `application/ports/file-storage.port.ts` (implementasi S3 di `infrastructure/storage/`, fake di
`tests/fakes/in-memory-file-storage.ts`):

```ts
export interface FileStorage {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
  publicUrl(key: string): string;
  // baru:
  get(key: string): Promise<{ body: ReadableStream<Uint8Array>; contentType: string; sizeBytes: number }>;
  head(key: string): Promise<{ contentType: string; sizeBytes: number } | null>;
  copy(sourceKey: string, targetKey: string): Promise<void>;
  createMultipart(key: string, contentType: string): Promise<{ uploadId: string }>;
  uploadPart(key: string, uploadId: string, partNumber: number, body: Uint8Array): Promise<{ etag: string }>;
  completeMultipart(key: string, uploadId: string, parts: { partNumber: number; etag: string }[]): Promise<void>;
  abortMultipart(key: string, uploadId: string): Promise<void>;
}
```

Gunakan klien S3 yang sudah dipakai adapter (jangan menambah paket baru). Lihat cara lama di
`../khena-backend/src/services/file.service.ts`.

ENV baru (backend `infrastructure/config/`, `.env.example`, `.env.test`):

| ENV | Default | Arti |
|---|---|---|
| `MEDIA_MAX_DIRECT_UPLOAD_BYTES` | `10485760` | Batas satu file upload langsung |
| `MEDIA_MAX_MULTIPART_UPLOAD_BYTES` | `524288000` | Batas satu file multipart |

**Selesai jika:** `bun run verify` hijau (test adapter memakai fake; test `isPermissionCode` untuk kode baru).
Commit: `feat(shared): dto katalog lanjutan, media, dan permission baru`.

---

## 2. Tahap 2 — Media library

### 2.1 Tabel

| Tabel | Kolom | Index/aturan |
|---|---|---|
| `folders` | `id`, `name` varchar(255), `parent_id` FK `folders` null, `path` text (mis. `/products/sofa`), audit | partial unique `(parent_id, name)` (pakai `coalesce(parent_id, '00000000-0000-0000-0000-000000000000')`), partial unique `path` |
| `media` | `id`, `folder_id` FK null, `name` varchar(255), `original_name` varchar(255) null, `type` varchar(30), `mime_type` varchar(100), `extension` varchar(10) null, `size_bytes` bigint(number), `object_key` text, `width`/`height` integer null, `alt_text` text null, `status` varchar(30) default `pending`, `upload_id` varchar(255) null (multipart berjalan), audit | index `folder_id`, partial unique `object_key` |

Kolom lama `storage_provider`, `bucket`, `duration`, `thumbnail_key`, `metadata` **tidak** dibuat (provider
tunggal dari config). Kalau UI lama menampilkan salah satunya, berhenti dan tanya.

### 2.2 Aturan (ikuti `../khena-backend/src/services/media.service.ts`, sesuaikan ke 00)

| Aturan | Error |
|---|---|
| Daftar mime yang diizinkan = `ALLOWED_MIME_TYPES` di service lama. Tipe dideteksi dari isi (`FileTypeDetector`); kategori klaim client (`image/…`) harus sama dengan hasil deteksi | `UnsupportedMediaTypeError("unsupported file type")` |
| Upload langsung > `MEDIA_MAX_DIRECT_UPLOAD_BYTES` | `PayloadTooLargeError("file too large")` |
| Multipart total > `MEDIA_MAX_MULTIPART_UPLOAD_BYTES` (dari `sizeBytes` saat init) | `PayloadTooLargeError("file too large")` |
| Nama folder 1–100 karakter, tanpa `/`, unik dalam parent | `BusinessRuleError("invalid folder name")` / `ConflictError("folder already exists")` |
| Path browse dinormalisasi (`/a//b/` → `/a/b`); path tidak ada | `NotFoundError("folder not found")` |
| Object key: `media/<yyyy>/<mm>/<ids.next()>.<ext>` (tidak bergantung folder, jadi pindah/rename folder tidak memindahkan objek) | - |
| Rename folder: update `path` folder itu dan **semua** turunannya dalam satu UoW | - |
| Hapus folder: soft delete folder + semua sub folder + semua media di dalamnya, satu UoW. Objek storage **tidak** dihapus (sama dengan 05 §5.2) | - |
| Hapus file: soft delete baris. Kalau file masih dirujuk (`colors.swatch_media_id`, `product_media`, `product_images`, `collections.cover/banner`, dimensi produk) → tolak | `ConflictError("media is in use")` |
| `PATCH /files/:id/object-key` lama | **Tidak** dibuat (objek tidak dipindah). Kalau UI lama memanggilnya, berhenti dan tanya |
| Media hasil multipart `pending` sampai `complete`; `browse` hanya menampilkan `ready` | - |
| `width`/`height` gambar: isi kalau mudah didapat tanpa paket baru; kalau tidak, biarkan null | - |

### 2.3 Use case (`application/media/`) dan endpoint

| `name` | Method & path (`/api/admin/media`) | Permission |
|---|---|---|
| `media.folder.create` | POST `/folder` `{ name, parentPath }` | `media.create` |
| `media.folder.update` | PUT `/folder/:id` `{ name?, parentId? }` | `media.update` |
| `media.folder.delete` | DELETE `/folder/:id` | `media.delete` |
| `media.file.upload_direct` | POST `/upload-direct` (multipart: `file`, `path`, `altText?`) | `media.create` |
| `media.file.multipart_init` | POST `/upload-multipart/init` `{ fileName, mimeType, sizeBytes, path }` → `{ mediaId, uploadId, partSize }` (`partSize` 10 MB) | `media.create` |
| `media.file.multipart_part` | POST `/upload-multipart/part` (multipart: `mediaId`, `partNumber`, `chunk`) → `{ partNumber, etag }` | `media.create` |
| `media.file.multipart_complete` | POST `/upload-multipart/complete` `{ mediaId, parts }` (verifikasi isi part pertama dengan `FileTypeDetector`, set `ready`) | `media.create` |
| `media.file.multipart_abort` | POST `/upload-multipart/abort` `{ mediaId }` (soft delete baris) | `media.create` |
| `media.browse` | GET `/` (root) dan GET `/*` (path), query `type?`, `search?`, `page`, `limit` (paginasi untuk `files`, `folders` selalu lengkap) | `media.read` |
| `media.file.get` | GET `/files/:id` | `media.read` |
| `media.file.download` | GET `/files/:id/download` (stream dengan `Content-Type` + `Content-Disposition`) | `media.read` |
| `media.file.update` | PATCH `/files/:id` `{ name?, altText?, folderId? }` | `media.update` |
| `media.file.delete` | DELETE `/files/:id` | `media.delete` |

`media.browse` mengembalikan `MediaBrowseDto` di dalam envelope; `meta` milik paginasi `files`
(pengecualian bentuk "array selalu dengan meta" tidak dilanggar karena `data` berupa objek).
`download` mengembalikan isi file (pengecualian envelope K29, 00 §4.3); error-nya tetap envelope.

**Selesai jika:** migrasi `media_library`; `bun run verify` hijau (test setiap baris tabel 2.2); uji manual:
buat folder `/products/sofa`, upload PNG 1 MB langsung, upload file 25 MB lewat multipart 3 part, rename
folder `products` → `catalog` lalu browse `/catalog/sofa` menampilkan kedua file. Commit:
`feat(backend): media library dengan folder dan multipart upload`.

---

## 3. Tahap 3 — Room type, kategori, finish, warna, care instruction

### 3.1 Tabel dan migrasi

| Tabel | Perubahan |
|---|---|
| `room_types` (baru) | `id`, `name` varchar(120), `slug` varchar(120), `sort_order` integer default 0, audit. Partial unique `slug` |
| `categories` | Tambah `room_type_id` FK. Migrasi: (1) tambah kolom nullable, (2) insert room type `General` (`slug: general`, actor `system`) kalau ada kategori, (3) isi semua kategori ke room type itu, (4) `SET NOT NULL`. Tulis langkah 2–3 sebagai SQL di file migrasi yang sama (edit file hasil `db:generate` **sebelum** di-commit dan sebelum migrate) |
| `finishes` (baru) | `id`, `name` varchar(120), audit. Partial unique `name` |
| `colors` | Tambah `finish_id` FK null, `swatch_media_id` FK `media` null, `notes` text null |
| `care_instructions` (baru) | `id`, `instruction` text, `sort_order` integer, audit |
| `product_care_instructions` (baru) | `id`, `product_id` FK, `care_instruction_id` FK, audit. Partial unique `(product_id, care_instruction_id)` |

### 3.2 Aturan dan endpoint

| Modul | Endpoint admin | Aturan (sumber lama) |
|---|---|---|
| Room type | GET/POST `/admin/room-types`, PATCH/DELETE `/admin/room-types/:id` | `room-type.service.ts`. Slug otomatis dari nama (pakai util slug kategori 05). Hapus room type yang masih punya kategori aktif → `ConflictError("room type is in use")` |
| Kategori | Endpoint 05 tetap; body create/update tambah `roomTypeId` (wajib saat create). Tambah GET `/admin/categories/stats` | `category.service.ts`. Stats = bentuk `CategoryStats` di `../khena-backpanel/src/api/categories.ts` (total, published, draft, room groups). List menerima filter `roomTypeId`, `status`, `sort` seperti lama dan mengembalikan `productCount` |
| Finish | GET/POST `/admin/finishes`, DELETE `/admin/finishes/:id` | `finish.service.ts`. Hapus finish yang dipakai warna → `ConflictError("finish is in use")` |
| Warna | Endpoint 05 tetap; body tambah `finishId?`, `swatchMediaId?`, `notes?` | `color.service.ts`. `swatchMediaId` harus media `ready` bertipe image |
| Care instruction | GET `/admin/care-instructions` (`care_instruction.read`) | Daftar tetap. Seed (tahap 7) mengisi teks dari seed/data lama; kalau tidak ada di kode lama, berhenti dan tanya teksnya |

Permission room type, finish = modul masing-masing. Kategori dan warna tetap `category.*`/`color.*`.

**Selesai jika:** migrasi `catalog_taxonomy`; `bun run verify` hijau; uji manual: kategori lama otomatis
masuk room type General; buat warna dengan finish + swatch. Commit:
`feat(backend): room type, finish, swatch warna, dan care instruction`.

---

## 4. Tahap 4 — Collection

| Tabel | Kolom |
|---|---|
| `collections` | `id`, `name` varchar(200), `slug` varchar(200), `description` text null (hanya kalau dipakai UI lama), `cover_media_id` FK null, `banner_media_id` FK null, `status` varchar(30) default `draft`, audit. Partial unique `slug` |
| `collection_items` | `id`, `collection_id` FK, `variant_id` FK `product_variants`, `sort_order` integer, audit. Partial unique `(collection_id, variant_id)` |

Endpoint admin `/admin/collections`: POST, GET (list + filter/sort lama), GET `/stats`, GET `/:id`, PATCH `/:id`
(item bersifat **replace**: kirim daftar `variantIds` terurut; baris lama yang tidak ada di-soft delete, yang
baru di-insert, urutan diperbarui), DELETE `/:id`. Aturan dari `collection.service.ts`. Varian yang
soft delete otomatis tidak tampil di detail collection.

**Selesai jika:** migrasi `catalog_collections`; `bun run verify` hijau. Commit: `feat(backend): modul collection`.

---

## 5. Tahap 5 — Perluasan produk dan varian

### 5.1 Kolom

| Tabel | Tambahan / perubahan |
|---|---|
| `products` | `depth_cm` integer null (ganti nama `length_cm` → `depth_cm` lewat `ALTER ... RENAME`, **bukan** drop), `product_dimension_media_id` FK null, `box_width_cm`/`box_depth_cm`/`box_height_cm` integer null, `box_weight_grams` integer null, `box_dimension_media_id` FK null. `weight_grams` tetap (berat produk) |
| `product_variants` | `discount_percent` integer null (0–99), `capital_price` bigint(number) not null default 0, `marketplace_price` bigint(number) null |
| `product_media` (baru) | `id`, `product_id` FK, `media_id` FK, `sort_order`, audit (showcase produk, lama `product_media_showcase`) |
| `product_images` | Tambah `media_id` FK null. Gambar dari media library mengisi `media_id` dan menyalin `object_key`, `mime_type`, `size_bytes` dari media |

Kalau rename `length_cm` memicu `DROP` di SQL hasil generate, tulis ulang menjadi `ALTER TABLE ... RENAME COLUMN`
sebelum migrate (00 §11).

### 5.2 Use case produk (mengganti perilaku 05 §4.4, test 05 disesuaikan)

Ikuti `../khena-backend/src/services/product.service.ts`:

| Use case | Perubahan |
|---|---|
| `catalog.product.create` | Body tambah: `productDimension`/`boxDimension` (`{ widthCm, depthCm, heightCm, weightGrams, mediaId? }`), `careInstructionIds[]`, `mediaIds[]` (showcase, urut), `collectionId?` (varian baru ikut ditambahkan ke collection), varian tambah `discountPercent?`, `capitalPrice`, `marketplacePrice?`, `imageMediaIds[]`. `compareAtPrice` dihitung (lihat Ringkasan) |
| `catalog.product.update` | PATCH partial. Kalau `variants` dikirim: item ber-`id` = update, tanpa `id` = varian baru (dengan `initialStock`), varian aktif yang tidak ada di body = soft delete (tolak kalau tinggal 0 varian). `careInstructionIds`, `mediaIds`, `imageMediaIds` per varian = **replace**. Semua dalam satu UoW. Aturan published ↔ varian visible (05 §4.2) tetap |
| `catalog.product.stats` (baru) | GET `/admin/products/stats` → bentuk `ProductStats` lama (`totalProducts`, `totalInventory`, `totalOutOfStock`, …; baca tipe lengkap di `../khena-backpanel/src/api/products.ts`) |
| `catalog.product.list` | Filter/sort seperti lama (`search`, `categoryId`, `status`, `sort: name\|createdAt\|status`, `order`) **plus** field ringkas 05 (harga, stok) tetap ada |
| `catalog.product.export_csv` (baru) | GET `/admin/products/bulk` → `text/csv` dengan kolom persis lama (lihat fungsi export di service lama). Respons file (K29) |
| `catalog.product.import_csv` (baru) | POST `/admin/products/bulk` (multipart `file`) → `{ data: { total, success, failed, results: [{ row, status, error? }] } }`. Satu baris gagal tidak menggagalkan baris lain; tiap baris satu UoW. Kolom & validasi = service lama. Paket CSV: `csv-parse` dan `csv-stringify` (K28) |

Media yang dirujuk (dimensi, showcase, gambar varian) harus `ready` dan bertipe image →
`BusinessRuleError("media must be a ready image")`.

### 5.3 Ongkir

Ubah perhitungan berat di use case ongkir/checkout 06: per item `(box_weight_grams ?? weight_grams) * quantity`.
Tambah test untuk kedua cabang.

**Selesai jika:** migrasi `catalog_product_extension`; `bun run verify` hijau (test lama 05/06 disesuaikan,
bukan dihapus); uji manual create → patch (ubah 1 varian, tambah 1, hapus 1) → detail sesuai; export lalu
import ulang CSV yang sama menghasilkan `failed: 0` untuk baris yang SKU-nya belum ada. Commit:
`feat(backend): perluasan produk, dimensi, harga modal, dan csv`.

---

## 6. Tahap 6 — API publik katalog versi lama

Storefront lama membaca endpoint di `../khena-website/infrastructure/api/endpoints.ts` dengan skema zod di
`../khena-website/infrastructure/api/schemas/`. Sediakan data yang cukup untuk **semua** field skema itu,
dalam envelope monorepo dan DTO `@khena/shared` (`Public*Dto`).

| Method | Path | Isi (sumber lama) |
|---|---|---|
| GET | `/categories` | Ganti bentuk: daftar **room type** published beserta kategorinya (`public-category.service.ts`), paginasi per room type (query `page`, `limit`). Webclient 08 yang memakai bentuk lama disesuaikan di tahap yang sama (ubah adapternya saja) |
| GET | `/collections` | Collection published + cover/banner URL + jumlah item (`public-collection.service.ts`) |
| GET | `/products` | Filter & sort lama (`public-product.service.ts`: room, category, collection, color, harga, sort). Item memuat `baseSku`, `discountPercent`, `price` (sebelum diskon) dan `priceAfterDiscount` seperti lama, plus field 05 yang sudah ada |
| GET | `/products/:key` | `:key` dicari sebagai **base SKU** (uppercase) dulu, lalu sebagai slug. Bentuk detail lama: dimensi produk & kardus + gambar, care instructions, showcase media, varian (warna + hex + swatch, images, price, discountPercent, priceAfterDiscount, stock) |
| GET | `/products/id/:id` | Detail yang sama, dicari dengan id (dipakai CMS "Designed for Life") |
| GET | `/products/:key/related` | Produk terkait: dari collection yang sama, lalu kategori yang sama (aturan lama), maks sesuai lama |

Aturan visibilitas 05 §6 tetap (produk/kategori published, varian visible). Tambahkan: room type harus aktif;
collection hanya `published`. `stock` publik adalah angka stok (lama juga mengirim angka).

**Selesai jika:** `bun run verify` hijau (test use case publik: base SKU dan slug sama-sama ketemu, varian
hidden tidak muncul, harga sebelum diskon benar); `bun run test:e2e` webclient tetap hijau. Commit:
`feat(backend): api publik katalog kompatibel storefront lama`.

---

## 7. Tahap 7 — Seed dan integration test

1. Perluas `scripts/seed.ts --sample` (idempoten): room type **Living Room** (`living-room`), **Dining Room**,
   **Bedroom**; kategori Sofa & Kursi → Living Room, Meja → Dining Room, Lemari → Bedroom; finish **Wood**,
   **Fabric**; warna lama dikaitkan ke finish; care instruction (tahap 3); collection **Signature** berisi
   `SOFA-001-BLK` dan `MEJA-001-OAK` (published). Nilai yang sudah dipakai e2e 07/08 **tidak** diubah.
   `capital_price` varian seed = 60% harga.
2. Integration test baru: rename folder memperbarui path turunan; replace item collection; patch produk dengan
   varian campuran (update/baru/hapus) rollback seluruhnya kalau satu varian gagal validasi.

**Selesai jika:** `bun run --cwd apps/backend test:integration` dan `bun run verify` hijau; perbarui
`apps/backend/README.md` (media library, taksonomi, CSV) dan status 11 di README instruksi. Commit:
`test(backend): seed dan integration test katalog lanjutan`.

---

## 8. Checklist pengujian manual

- [ ] Upload video MP4 50 MB lewat multipart, lalu download → file utuh (bandingkan ukuran).
- [ ] Hapus media yang dipakai sebagai swatch → 409 `media is in use`.
- [ ] `GET /api/products/SOFA-001` dan `GET /api/products/sofa-alpha` mengembalikan produk yang sama.
- [ ] Checkout produk dengan berat kardus diisi → ongkir memakai berat kardus.

## 9. Di Luar Scope (JANGAN dikerjakan)

- Halaman webadmin (12) dan storefront (17).
- Thumbnail/resize gambar, CDN, pemindahan objek storage.
- Harga modal per batch stok (lihat 13 untuk `unit_cost` di ledger).
