# 25 — Perbaikan Katalog: Care Instruction, Berat, Warna, Detail Produk, dan Umpan Balik Form

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **24**.
- Sumber: hasil uji browser owner (2026-12-11) terhadap kode setelah instruksi 17. Nomor temuan (#) dipakai
  juga di 26 dan 27.
- Pola yang dipakai ulang: CRUD referensi sederhana `pages/jobs/JobReferencesPage.tsx` (Departments & Types,
  instruksi 16), katalog [05](05-backend-katalog-media.md)/[11](11-backend-katalog-lanjutan-media.md)/[12](12-webadmin-katalog-identik.md),
  RBAC + `PERMISSION_REGISTRY` [04](04-backend-auth-rbac.md), divergensi/regresi parity
  [18 §1](18-storefront-jujur-katalog-data-situs.md#1-tahap-1--harness-parity-divergensi-dan-baseline-regresi).
- Keputusan owner: K19, K31, **K49, K50** ([00 §13.3](00-aturan-global.md#133-keputusan-tambahan-2026-12-11-berlaku-untuk-instruksi-1827)).

## 0. Ringkasan

| # | Temuan | Akar masalah (sudah diverifikasi) | Tahap |
|---|---|---|---|
| 1 | Produk **tidak bisa dibuat/diedit**: form mewajibkan ≥ 1 care instruction, tabel `care_instructions` kosong | Isi tabel hanya dibuat `seed --sample`; permission `care_instruction` hanya `read`; tidak ada UI/endpoint tulis (sama dengan backend lama) | 1–2 |
| 16 | Save produk/koleksi gagal tanpa umpan balik (error di tab lain/bawah lipatan); pilihan Department/Employment Type kosong tanpa pesan | Form tidak berpindah ke tab/field yang error | 3 |
| 2 | PDP storefront: "Weight: 40000 kg" | API publik mengirim `weight` dalam **gram** (`weight_grams`), webclient menulis "kg" | 4 |
| 7 | Halaman Color tidak menampilkan warna tanpa material type | Daftar dikelompokkan per finish; warna `finish_id = null` tidak punya grup | 4 |
| 13 | Detail produk admin: Price/Cost/Margin/Stock selalu "—" | Nilai di-hardcode di `ProductDetail.tsx` (disalin dari backpanel lama) | 4 |

**Bukan bug (jangan diubah):** editor varian menghitung Compare Price = `price / (1 − discount%)` dan Profit =
`price − cost`. Ini benar: di backend `price` adalah harga jual **setelah** diskon dan `compare_at_price` dihitung
`computeCompareAtPrice` (`domain/catalog/variant.ts`); storefront memakai `priceAfterDiscount = price`.

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K49:** care instruction dikelola admin lewat menu **Care Instructions** (CRUD + urutan), permission
  `care_instruction: ["create","read","update","delete"]`. Seed **wajib** (tanpa `--sample`) mengisi daftar default
  bila tabel kosong. Hapus care instruction yang masih dipakai produk tidak terhapus → 409.
- **K50:** perbaikan di instruksi 25–27 yang membuat tampilan berbeda dari app lama **disetujui** sebagai divergensi
  K31. Setiap perbedaan tetap wajib dicatat di `divergences.ts` (teks → `OLD_APP_PATCHES`, elemen baru →
  `NEW_ONLY_SELECTORS`) atau dipindah ke spec regresi, dengan `decision: "K50"` (atau K49 untuk menu baru).

---

## 1. Tahap 1 — Backend: CRUD care instruction dan seed default

1. `packages/shared/src/permissions.ts`: `care_instruction: ["create", "read", "update", "delete"]`. Jalankan
   sinkron permission seperti biasa (role sistem Owner otomatis mendapat kode baru, 09 §2).
2. Migrasi: partial unique `lower(instruction)` where not deleted + index `deleted_at` di `care_instructions`
   (`db:generate --name care_instruction_unique`; baca SQL, tanpa `DROP`). Kalau data lokal punya duplikat
   sehingga index gagal, berhenti dan tanya.
3. Domain `domain/catalog/care-instruction.ts`: aturan teks (trim, 3–255 karakter) → `BusinessRuleError("invalid care instruction")`.
   Repository tambah `create`, `update`, `softDelete`, `findByText`, `countProductsUsing(id)`.
4. Use case `catalog.care_instruction.{list,create,update,delete}` di `application/catalog/care-instruction-use-cases.ts`:
   duplikat (case-insensitive) → `ConflictError("care instruction already exists")`; delete saat dipakai produk
   (baris `product_care_instructions` aktif pada produk tidak terhapus) → `ConflictError("care instruction is in use")`;
   tidak ada → 404.
5. Controller: tambah POST `/`, PATCH `/:id` (`{ instruction?, sortOrder? }`), DELETE `/:id` pada prefix
   `/admin/care-instructions` yang sudah ada (sekarang di `admin-finish.controller.ts`; boleh dipindah ke file
   sendiri). GET list tetap `care_instruction.read`, urut `sort_order, instruction`.
6. Seed (`apps/backend/scripts/seed.ts`): `DEFAULT_CARE_INSTRUCTIONS` (bahasa Inggris, K19), disisipkan di seed
   **wajib** hanya kalau tabel belum punya baris aktif:
   ```ts
   const DEFAULT_CARE_INSTRUCTIONS = [
     "Wipe clean with a soft, damp cloth.",
     "Avoid direct sunlight.",
     "Keep away from heat sources and open flames.",
     "Avoid harsh chemicals or bleach.",
   ] as const;
   ```
   `seedSampleCatalog` memakai daftar ini (hapus `SAMPLE_CARE_INSTRUCTIONS` berbahasa Indonesia). Seed tetap idempoten.
7. Test: tiap aturan + 409 + permission (tanpa `care_instruction.create` → 403); seed dua kali tidak menduplikasi.

**Selesai jika:** migrasi `care_instruction_unique`; `bun run verify` hijau. Commit: `feat(backend): kelola care instruction dan seed default`.

---

## 2. Tahap 2 — Webadmin: menu Care Instructions

1. `nav-items.ts` grup CONTENT, tepat setelah "Color":
   `{ label: "Care Instructions", icon: IconDroplet, path: "/care-instructions", permissions: ["care_instruction.read"] }`.
2. `pages/care-instructions/CareInstructionsPage.tsx` — salin gaya `JobReferencesPage.tsx` (PageHeader, tabel,
   modal tambah/ubah, menu baris, konfirmasi hapus Mantine). Kolom: Order (`NumberInput` di modal), Instruction,
   Updated. Teks: title `Care Instructions`, subtitle `Manage the care guidance shown on product pages`, tombol
   `Add Instruction`. Aksi dibungkus `IfCan` sesuai permission. Error 409 tampil di field.
3. Product editor tab Materials & Care: saat daftar kosong tampilkan `No care instructions yet.` + tautan
   `Add care instructions` ke `/care-instructions` (hanya kalau punya `care_instruction.create`).
4. Parity: `NEW_ONLY_SELECTORS` `{ decision: "K49", selector: 'a[href="/care-instructions"]' }`; regresi
   `specs/webadmin/care-instructions.regression.ts` (daftar terisi, kosong, modal) + fixture baru.
5. E2E `e2e/care-instructions.spec.ts`: tambah, duplikat ditolak, ubah, hapus yang dipakai produk ditolak, hapus
   yang tidak dipakai berhasil; `e2e/products.spec.ts`: **buat produk baru lewat UI sampai tersimpan** (sebelumnya
   mustahil) dan edit produk seed lalu simpan.

**Selesai jika:** `bun run verify` hijau; e2e webadmin hijau; `bun run parity` penuh hijau. Commit:
`feat(webadmin): menu care instructions`.

---

## 3. Tahap 3 — Webadmin: umpan balik form yang gagal divalidasi (#16)

1. `ProductEditor.tsx`: `handleSubmit(onValid, onInvalid)`. `onInvalid(errors)`:
   - tentukan tab pertama yang memuat field error (buat peta `field → tab` di satu konstanta di file itu);
   - pindah ke tab itu, lalu `setFocus` ke field pertama yang error (atau `scrollIntoView` kalau field tidak fokus-able);
   - `notify.error("Please fix the highlighted fields.", "Product not saved")`.
2. `CollectionEditor.tsx`: pola yang sama (hero/cover image wajib → scroll ke kartu gambar + notify).
3. Job editor: `Select` Department dan Employment Type memakai `nothingFoundMessage` / teks kosong
   `No departments yet. Add one in Departments & Types.` (dan padanannya untuk employment type).
4. Cari form lain dengan pola tab/section yang sama (`grep -rn "Tabs" apps/webadmin/src/presentation/pages --include=*Editor.tsx`)
   dan terapkan pola yang sama bila errornya bisa tersembunyi.
5. E2E: products — submit dengan field wajib di tab lain kosong → tab berpindah dan notifikasi tampil; collections —
   save tanpa hero image → notifikasi tampil.

**Selesai jika:** `bun run verify` hijau; e2e webadmin hijau. Commit: `fix(webadmin): arahkan ke field yang gagal validasi saat simpan`.

---

## 4. Tahap 4 — Berat di storefront, warna tanpa material, ringkasan detail produk

1. **Berat (#2):** `packages/shared` DTO detail produk publik: beri komentar `weight` = **gram** (jangan ubah kontrak).
   Webclient: fungsi `formatWeightKg(grams)` di `presentation/lib/format.ts` → `40000` → `40 kg`, `12500` → `12.5 kg`
   (maks 1 desimal, tanpa `.0`). Pakai di `product-detail.tsx` untuk berat produk **dan** berat box (kalau tampil).
   E2E `e2e/product.spec.ts`: accordion Dimensions menampilkan berat dalam kg sesuai seed.
2. **Warna tanpa material type (#7):** halaman Color menampilkan grup terakhir `No material type` berisi warna dengan
   `finish = null` (kartu warna sama, bisa diedit/hapus). Grup tidak dirender kalau kosong. Fixture parity yang
   tidak punya warna tanpa finish tidak berubah; tambah regresi `color-no-finish.regression.ts`. E2E: warna tanpa
   material type tampil dan bisa diedit.
3. **Ringkasan detail produk (#13):** `ProductDetail.tsx` kartu Pricing & Inventory dihitung dari varian produk
   (data detail admin yang sudah ada; kalau stok/harga modal varian belum ada di DTO detail, tambahkan field di
   DTO + mapper backend, jangan query terpisah dari frontend):
   - Price: rentang harga jual (`price`) varian, mis. `Rp 4.500.000` atau `Rp 4.500.000 – Rp 6.000.000`.
   - Cost: rentang `capitalPrice` (hanya untuk admin yang berhak melihat harga modal; kalau DTO menyembunyikannya, tampilkan `—`).
   - Margin: rata-rata `(price − capitalPrice) / price` antarvarian dalam persen bulat; `—` kalau cost tidak tersedia.
   - Stock: jumlah stok semua varian.
   Format rupiah memakai helper format webadmin yang sudah ada. Divergensi (K50): backpanel lama selalu menampilkan
   "—", dan angka tidak bisa di-patch lewat `OLD_APP_PATCHES`. Kalau hanya kartu ini yang berbeda, mask kartu itu di
   spec parity detail produk dan tambah regresi `product-detail.regression.ts` untuk kartunya; kalau lebih banyak
   yang berbeda, pindahkan seluruh test detail produk ke regresi.

**Selesai jika:** `bun run verify` hijau; e2e webadmin + webclient hijau; `bun run parity` penuh hijau. Perbarui
status 25 di README. Commit: `fix(webadmin): berat storefront, warna tanpa material, dan ringkasan detail produk`
(boleh dipisah dua commit: `fix(webclient)` untuk berat, `fix(webadmin)` untuk sisanya).

## 5. Checklist pengujian manual

- [ ] Database baru + seed wajib → buat produk dari nol lewat webadmin berhasil.
- [ ] Hapus care instruction yang dipakai produk → pesan "care instruction is in use".
- [ ] PDP produk 40 kg menampilkan `40 kg`.
- [ ] Simpan produk dengan field kosong di tab lain → otomatis pindah ke tab itu.

## 6. Di Luar Scope (JANGAN dikerjakan)

- Mengubah semantik `price` varian (harga setelah diskon) atau label "Price" di editor.
- Terjemahan care instruction per bahasa.
