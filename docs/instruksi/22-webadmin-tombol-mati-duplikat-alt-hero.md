# 22 — Webadmin: Tombol Tanpa Fungsi, Duplikat Produk, dan Alt Text Hero

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **21** (khususnya 19: `ComingSoonPanel`, `SettingsPage`, navigasi Settings).
- Pola yang dipakai ulang: create produk + aturan SKU/slug [05](05-backend-katalog-media.md)/[11](11-backend-katalog-lanjutan-media.md)
  (`create-product.use-case.ts`, `domain/catalog/{product,variant}.ts`), webadmin Products
  [12](12-webadmin-katalog-identik.md), CMS hero [16 §1](16-cms-karier-pesan-dashboard.md#1-tahap-1--backend-cms-halaman),
  navigasi + permission [10 §2.3](10-fondasi-paritas-ui.md#23-navigasi-presentationcomponentsnav-itemsts),
  divergensi/regresi parity [18 §1](18-storefront-jujur-katalog-data-situs.md#1-tahap-1--harness-parity-divergensi-dan-baseline-regresi).
- Referensi lama: backpanel lama juga punya menu "Duplicate" nonaktif dan Home berisi teks scaffold; keduanya
  **tidak** disalin lagi (K41–K43).
- Keputusan owner: K31, **K41–K43** ([00 §13.3](00-aturan-global.md#133-keputusan-tambahan-2026-12-11-berlaku-untuk-instruksi-1827)).

## 0. Ringkasan

| # | Lokasi | Sekarang | Sesudah | Tahap |
|---|---|---|---|---|
| 1 | Beranda `/` untuk admin tanpa `dashboard.read` | Teks scaffold developer + tombol "Next Step" mati | Redirect ke menu pertama yang boleh dibuka; kalau tidak ada, sapaan | 1 |
| 2 | Tombol "Go Back" (Coming soon, 404, Forbidden) | Tidak ada aksi | Kembali ke halaman sebelumnya, atau `/` | 1 |
| 3 | Customers → detail → "Send email" | Toast "not available yet" | Membuka aplikasi email (`mailto:`) | 1 |
| 4 | Products → menu baris → "Duplicate" | Selalu nonaktif | Modal duplikat → produk Draft baru | 2–3 |
| 5 | Pages → Main/Bottom Hero → "Image alt text" | Wajib diisi tapi dibuang | Disimpan dan dipakai storefront | 4 |

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K41:** beranda admin tanpa `dashboard.read` → redirect ke item sidebar pertama (urutan `NAV_SECTIONS`)
  yang terlihat **dan punya permission** (item tanpa permission seperti "Settings" dilewati). Tidak ada →
  halaman sapaan. "Go Back" = halaman sebelumnya atau `/`. "Send email" = `mailto:`.
- **K42:** duplikat produk:
  - Admin mengisi **Name** (default `<nama> (Copy)`) dan **Base SKU baru**. SKU varian = base SKU baru +
    akhiran lama (`SOFA01-GRY` → `SOFA02-GRY`). Slug dibuat otomatis dari nama, diberi akhiran `-2`, `-3`, …
    kalau sudah dipakai.
  - Salinan **selalu** `draft`, stok 0 (tanpa baris ledger).
  - Ikut disalin: semua kolom produk, varian (harga, harga modal, diskon, warna, visibility, urutan), gambar
    produk/varian (`product_images`, objek storage yang **sama** dipakai bersama; aman karena hapus gambar
    tidak menghapus objek storage), media lifestyle (`product_media`), care instruction.
  - **Tidak** ikut: stok, keanggotaan collection, wishlist, riwayat order/PO.
  - Permission `product.create`.
- **K43:** alt text hero disimpan seperti section Signature: `image: { url, alt }`. Baris lama yang menyimpan
  `image` sebagai string dikonversi dengan **migrasi data** (alt = headline).

---

## 1. Tahap 1 — Webadmin: beranda, Go Back, Send email

1. Beranda (`presentation/app/router.tsx`, `HomeRoute`):
   - Punya `dashboard.read` → `Dashboard` (tidak berubah).
   - Selain itu cari item pertama di `NAV_SECTIONS` dengan `item.permissions.length > 0 &&
     canSeeNavItem(item, permissions)` → `<Navigate to={item.path} replace />`. Taruh pencariannya di fungsi
     murni `firstAccessibleNavPath(permissions)` di `nav-items.ts` (dengan test kalau webadmin punya unit test;
     kalau tidak, cukup e2e).
   - Tidak ada → `Home.tsx` ditulis ulang: `Container` + `Title order={2}` `Welcome, <nama admin>` +
     `Text c="dimmed"` `Your role does not have access to any menu yet. Please contact an owner to request access.`
     Hapus seluruh teks scaffold dan tombol "Next Step".
2. "Go Back" (`ComingSoonPanel` dari 19):
   - Tambah prop opsional `onBack?: () => void`; tombol "Go Back" hanya dirender kalau `onBack` ada.
   - `PlaceholderPage` (dipakai 404 dan Forbidden) mengirim
     `onBack={() => (location.key !== "default" ? navigate(-1) : navigate("/"))}` (`useLocation` dari
     React Router: `key === "default"` berarti halaman pertama yang dibuka, tidak ada riwayat di app).
   - Tab placeholder di `SettingsPage` **tidak** mengirim `onBack` (tombol kembali di dalam tab tidak berguna).
     Kalau baseline regresi `settings.regression.ts` berubah karena ini, perbarui (18 §1.3 butir 4).
3. "Send email" (`pages/customers/CustomerDetail.tsx`): `Button variant="default" component="a"
   href={\`mailto:${customer.email}\`}`; hapus toast "Email composer is not available yet". Tampilan tidak berubah.
4. E2E:
   - `e2e/rbac.spec.ts`: admin dengan role berisi hanya `product.read` membuka `/` → berakhir di `/products`;
     admin dengan role tanpa permission apa pun → melihat `Welcome, <nama>` dan teks hubungi owner.
   - `e2e/rbac.spec.ts` (atau spec 404 yang ada): buka `/products`, lalu `/halaman-tidak-ada`, klik "Go Back" →
     kembali ke `/products`; buka `/halaman-tidak-ada` langsung di tab baru, klik "Go Back" → `/` (lalu redirect sesuai butir 1).
   - `e2e/customers.spec.ts`: tombol "Send email" punya `href` `mailto:<email customer>`.

**Selesai jika:** `bun run verify` hijau; seluruh e2e webadmin hijau; `bun run parity` penuh hijau. Commit:
`fix(webadmin): beranda, tombol go back, dan send email berfungsi`.

---

## 2. Tahap 2 — Backend: duplikat produk

### 2.1 Use case `application/catalog/duplicate-product.use-case.ts`

`name = "catalog.product.duplicate"`, input `{ sourceId, name, baseSku }`, output detail produk baru (mapper
yang sama dengan `GET /api/admin/products/:id`).

Urutan:

1. Baca sumber (produk tidak terhapus + varian tidak terhapus + gambar + media + care instruction). Tidak ada →
   `NotFoundError("product not found")`.
2. `name` di-trim, wajib, maks 200 (aturan yang sama dengan create). `baseSku = normalizeSku(input.baseSku)` →
   `assertValidBaseSku`.
3. SKU varian baru: `baseSku + variant.sku.slice(source.baseSku.length)` lalu `assertVariantSku(baseSku, sku)`
   dan `assertNoDuplicateSkus`. Varian lama yang SKU-nya tidak diawali `<baseSku lama>-` (data lama) →
   `BusinessRuleError("variant sku <sku> does not start with the base sku")`.
4. Cek konflik **sebelum** transaksi, dengan pesan yang sama dengan create: base SKU → `ConflictError("base sku already exists")`,
   SKU varian → `ConflictError("sku already exists")`.
5. Slug: `slugify(name)`; kalau dipakai, coba `<slug>-2` … `<slug>-50`; semuanya dipakai →
   `ConflictError("slug already exists")`. Fungsi murni pembentuk kandidat di `domain/shared/slug.ts` + test.
6. Satu `uow.run`: insert produk (`status: "draft"`, semua kolom lain disalin), varian (id baru, peta
   `idLama → idBaru`), `product_images` (id baru, `variantId` dipetakan, `objectKey`/`mimeType`/`sizeBytes`/
   `altText`/`mediaId`/`sortOrder` disalin), `product_media`, `product_care_instructions`. **Tidak** ada baris
   `stock_movements` dan `collection_items`. Pakai method repository yang sudah ada; tambah method baru di
   interface domain kalau perlu (mis. `productImages.listByProduct`), jangan query langsung dari use case.
   Konflik unik di DB yang tetap terjadi (balapan) dipetakan ke 409 oleh error handler yang ada.
7. Actor `admin:<id>` di semua baris.

### 2.2 Endpoint

`POST /api/admin/products/:id/duplicate`, body `t.Object({ name: t.String({ minLength: 1, maxLength: 200 }),
baseSku: t.String({ minLength: 1, maxLength: 40 }) })`, permission `product.create`, respons 201 envelope
detail produk. Tambahkan di `admin-product.controller.ts` mengikuti pola endpoint POST di file itu.

### 2.3 Test

- Salinan berstatus draft, slug `<slug>-2` saat nama sama, SKU varian `SOFA02-GRY` dari `SOFA01-GRY`.
- Gambar varian menunjuk varian **baru**; objek storage tidak diupload ulang (fake storage tidak bertambah).
- Stok varian salinan 0; tidak ada `collection_items` untuk varian salinan.
- Base SKU/SKU varian bentrok → 409; base SKU tidak valid → 400; sumber terhapus → 404; tanpa
  `product.create` → 403.
- Menghapus gambar di salinan tidak memengaruhi gambar produk asli.

**Selesai jika:** `bun run verify` hijau. Tidak ada migrasi. Commit: `feat(backend): duplikat produk`.

---

## 3. Tahap 3 — Webadmin: modal Duplicate

1. Port/adapter/hook: `duplicateProduct(id, { name, baseSku })` (pola create produk di `http-product.repository.ts`
   dan `hooks/products.ts`), invalidate list produk.
2. `pages/products/DuplicateProductModal.tsx` (gaya `CustomerFormModal.tsx`/modal produk yang ada):
   - Title `Duplicate product`.
   - `TextInput` Name (default `<nama> (Copy)`, wajib, maks 200).
   - `TextInput` Base SKU (wajib, otomatis uppercase saat diketik, pola `^[A-Z0-9]+(-[A-Z0-9]+)*$`, maks 40,
     pesan `Use letters, numbers, and dashes only`).
   - Daftar pratinjau SKU varian baru (`Text size="xs" c="dimmed"`), dihitung dengan rumus yang sama dengan
     backend; diperbarui saat Base SKU diketik.
   - `Text size="xs" c="dimmed"`: `The copy is saved as a draft with zero stock. Collections are not copied.`
   - Tombol `Cancel` dan `Duplicate`. Error 409/400 dari backend tampil di field yang sesuai (pola
     `form-errors.ts`).
   - Sukses → `notify.success("Product duplicated")`, tutup modal, `navigate(\`/products/${newId}/edit\`)`.
3. `ProductsList.tsx`: menu "Duplicate" aktif dan membuka modal; dibungkus `IfCan code="product.create"`
   (hapus komentar "Tidak ada endpoint duplicate produk").
4. Parity: menu baris tidak dibuka di screenshot yang ada (cek). Modal baru → regresi
   `specs/webadmin/products-duplicate.regression.ts` (modal terbuka dengan pratinjau SKU) memakai fixture produk
   yang ada.
5. E2E `e2e/products.spec.ts`: duplikat produk seed dengan base SKU unik → mendarat di editor salinan, status
   Draft, SKU varian berawalan base baru; duplikat lagi dengan base SKU yang sama → error tampil di field Base SKU.

**Selesai jika:** `bun run verify` hijau; e2e webadmin hijau; `bun run parity` penuh hijau. Commit:
`feat(webadmin): duplikat produk dari daftar products`.

---

## 4. Tahap 4 — Alt text hero tersimpan (K43)

1. `packages/shared/src/dto/page-content.ts`: `HeroSectionData.image` menjadi `{ url: MediaUrl; alt: string }`
   (bentuk yang sama dengan Signature).
2. `apps/backend/src/domain/cms/page.ts`: `HERO = obj({ eyebrow: str, headline: str, image: obj({ url: str, alt: str }), ctaLabel: str, ctaHref: str })`.
   Penanda `@file:`/`storage:` di `image.url` sudah ditangani `mapStrings` (sama dengan Signature); pastikan
   lewat test.
3. Migrasi **data** (tanpa perubahan schema): `bun run --cwd apps/backend db:generate --custom --name hero_image_alt`,
   isi file SQL yang dibuat dengan:
   ```sql
   UPDATE pages
   SET data = jsonb_set(data, '{image}', jsonb_build_object('url', data->'image', 'alt', COALESCE(data->>'headline', ''))),
       updated_at = now(),
       updated_by = 'system'
   WHERE page = 'home'
     AND section IN ('mainHero', 'bottomHero')
     AND jsonb_typeof(data->'image') = 'string';
   ```
   (Cek nama kolom/tabel sebenarnya di schema `cms.ts`; kalau berbeda, sesuaikan. Kalau `--custom` tidak
   didukung versi drizzle-kit yang terpasang, berhenti dan tanya.) Baca SQL sebelum `db:migrate`.
4. Seed `--sample` (`apps/backend/scripts/seed.ts`): hero ditulis dalam bentuk objek.
5. Webadmin `pagesMapper.ts` `heroToPayload`: `image: { url: collector.ref(form.image), alt: form.image.alt }`
   (pola `signatureToPayload`). Hapus komentar "alt tidak disimpan". `heroFromRow` tetap membaca dua bentuk.
6. Webclient: mapper `landing-content.ts` sudah membaca string maupun objek; tidak perlu diubah kecuali
   typecheck meminta. Pastikan `alt` hero di storefront = alt yang diisi admin.
7. Parity: fixture `fixtures/new/*.json` yang berisi hero (`pages-full.json`, skenario landing webclient) diubah
   ke bentuk objek. Tampilan tidak berubah.
8. Test backend: create/update hero dengan `image.url = "@file:f0"` → tersimpan `storage:...` dan `alt` tetap;
   hero berbentuk string ditolak validator; integration test migrasi tidak diperlukan, tetapi jalankan
   `db:reset:test` dan pastikan seed lolos validator.
9. E2E `apps/webadmin/e2e/pages.spec.ts`: ubah alt text Main Hero → simpan → buka ulang editor, alt tetap.
   `apps/webclient/e2e`: landing menampilkan gambar hero dengan atribut `alt` sesuai seed.

**Selesai jika:** migrasi `hero_image_alt` (hanya `UPDATE`); `bun run verify` hijau; e2e webadmin + webclient hijau;
`bun run parity` penuh hijau. Perbarui status 22 di README. Commit: `feat(backend): alt text hero tersimpan di cms`.

## 5. Checklist pengujian manual

- [ ] Admin dengan role hanya `stock.read` membuka `/` → langsung ke Stocks.
- [ ] 404 setelah navigasi → Go Back kembali ke halaman sebelumnya.
- [ ] Send email membuka aplikasi email dengan alamat customer.
- [ ] Duplikat produk dengan 3 varian dan 5 gambar → salinan Draft lengkap, stok 0, gambar tampil.
- [ ] Alt text hero diubah di webadmin → `alt` gambar hero di storefront ikut berubah.

## 6. Di Luar Scope (JANGAN dikerjakan)

- Composer email di dalam webadmin (bisa dibangun di atas port `Mailer` instruksi 23; belum direncanakan).
- Duplikat collection, kategori, atau varian tunggal.
- Teks petunjuk `ReplyComposer` yang berbahasa Indonesia: sama persis dengan backpanel lama (parity), dibiarkan.
