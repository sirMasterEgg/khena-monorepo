# 13 — Stok, Supplier & Purchase Order (Backend + Webadmin)

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **12**.
- Pola yang dipakai ulang: ledger stok [05 §4](05-backend-katalog-media.md#4-tahap-4--produk-varian-stok)
  (append-only, `lockForUpdate`), nomor invoice berurutan `invoice_sequences` [06 §2](06-backend-checkout-order.md#2-tahap-2--schema--domain-order),
  CSV import per baris [11 §5.2](11-backend-katalog-lanjutan-media.md#52-use-case-produk-mengganti-perilaku-05-44-test-05-disesuaikan),
  halaman identik [10 §0](10-fondasi-paritas-ui.md#cara-kerja-identik-100-di-seri-1017).
- Referensi lama:
  - Backend: `../khena-backend/src/services/{stock,supplier,purchase-order}.service.ts`, repository dengan nama sama,
    `src/models/{stock,supplier,purchase-order}.model.ts`.
  - Webadmin: `../khena-backpanel/src/pages/stocks/*`, `src/pages/purchasing/*`, `src/api/{stocks,suppliers,purchaseOrders}.ts`.
- Keputusan owner: K18–K23, K27, K28.

## 0. Ringkasan

| Lama | Monorepo |
|---|---|
| Tabel `stocks` (quantity, capital_price, reason teks bebas, is_adjustment) | `stock_movements` 05 + kolom `unit_cost` dan `reason` enum + `note` (teks bebas lama masuk `note`) |
| Cek stok tanpa lock (komentar "jangan menambah locking") | **Wajib** `lockForUpdate` varian di dalam UoW (09 §2) |
| Adjustment dicari dengan SKU | Sama (endpoint lama memakai SKU); endpoint 05 per `variantId` tetap ada |
| PO invoice `PO-YYYYMM-NNNN` dihitung dari `max()` | Pakai `invoice_sequences` (prefix `PO`) seperti invoice `WEB` 06 |
| `detail_product_id` | `variant_id` |

Halaman webadmin:

| Route | File lama | Permission |
|---|---|---|
| `/stocks` | `pages/stocks/*` | `stock.read` (aksi: `stock.create`) |
| `/purchasing`, `/purchasing/:tab` (`suppliers` \| `purchase-orders`) | `pages/purchasing/*` | `supplier.read` / `purchase_order.read` |

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- `STOCK_MOVEMENT_REASONS` (shared) ditambah: `purchase_order` (PO diterima), `pos`, `order_sales`,
  `marketplace`, `marketplace_cancel`, `order_sales_cancel`. Nilai yang sudah ada tidak diubah. Alasan
  dipakai 15.
- Kolom "Source" di aktivitas stok lama (`ADJUSTMENT` / `SYSTEM`) = `reason === "adjustment" ? "ADJUSTMENT" : "SYSTEM"`.

---

## 1. Tahap 1 — Backend stok

### 1.1 Schema

`stock_movements`: tambah `unit_cost` bigint(number) null. Isi:
- `initial`/`adjustment`: `capital_price` varian saat itu.
- `purchase_order`: `unit_cost` item PO.
- lainnya: `capital_price` varian saat itu.

### 1.2 Use case dan endpoint (`/api/admin/stocks`, ikuti `stock.service.ts` + repository lama)

| `name` | Method & path | Permission | Aturan |
|---|---|---|---|
| `catalog.stock.adjust_by_sku` | POST `/adjustments` `{ sku, adjustmentType: "increase"\|"decrease", quantity (1–100000), reason? }` | `stock.create` | UoW + lock; stok tidak boleh negatif (`BusinessRuleError("insufficient stock for <sku>")`); ledger `reason: "adjustment"`, `note: reason`. Respons = bentuk lama (`stockBefore`, `stockAfter`, …) |
| `catalog.stock.bulk_adjust` | POST `/bulk-adjustments` (multipart `file` CSV, kolom `sku,adjustment_type,quantity,reason`) | `stock.create` | Per baris satu UoW; hasil `{ total, successCount, failedCount, results }`. Pesan error baris **diterjemahkan ke Inggris huruf kecil** (lama: "sku wajib diisi" → `"sku is required"`, "csv kosong" → `"csv is empty"`) |
| `catalog.stock.bulk_example` | GET `/bulk-adjustments/example` | `stock.read` | CSV contoh persis lama (baris "Stock correction", "Damaged item") |
| `catalog.stock.activity` | GET `/adjustments/activity` (paginasi + filter lama) | `stock.read` | Join varian/produk; `source` seperti Keputusan |
| `catalog.stock.stats` | GET `/stats` | `stock.read` | Bentuk lama (total SKU, out of stock, running low, nilai stok = Σ stok × capital_price, …; baca repository lama) |
| `catalog.stock.reorder_list` | GET `/reorder-list?status=OUT_OF_STOCK\|RUNNING_LOW` | `stock.read` | `RUNNING_LOW` = `0 < stok ≤ products.min_stock_alert`; `reorderAt` = `min_stock_alert` |
| `catalog.stock.sku_status` | GET `/:sku/status` | `stock.read` | 404 kalau SKU tidak ada |

Endpoint CSV contoh = respons file (K29).

**Selesai jika:** migrasi `stock_unit_cost`; `bun run verify` hijau (test: decrease melebihi stok, CSV dengan
baris campuran, reorder RUNNING_LOW vs OUT_OF_STOCK); uji manual dua request decrease bersamaan pada stok 1
→ hanya satu sukses. Commit: `feat(backend): penyesuaian stok per sku, csv, statistik, dan reorder`.

---

## 2. Tahap 2 — Backend supplier

Tabel `suppliers`: `id`, `name` varchar(255), `contact_person` varchar(255) null, `phone` varchar(20) null,
`email` varchar(320) null (lowercase), `note` text null, audit. Partial unique `lower(name)`.

Endpoint `/api/admin/suppliers`: POST, GET (search + paginasi), GET `/:id`, PATCH `/:id`, DELETE `/:id`.
Permission `supplier.*` (tambah ke registry: `supplier: ["create","read","update","delete"]`). Hapus supplier
yang punya PO aktif berstatus `draft`/`ordered` → `ConflictError("supplier has open purchase orders")`
(cek service lama; kalau lama berbeda, ikuti lama dan catat di commit).

**Selesai jika:** migrasi `suppliers`; `bun run verify` hijau. Commit: `feat(backend): modul supplier`.

---

## 3. Tahap 3 — Backend purchase order

### 3.1 Tabel

| Tabel | Kolom |
|---|---|
| `purchase_orders` | `id`, `supplier_id` FK, `invoice_number` varchar(30), `order_date` date, `expected_delivery_date` date null, `total_amount` bigint(number), `note` text null, `status` varchar(30), `received_at` timestamptz null, audit. Partial unique `invoice_number` |
| `purchase_order_items` | `id`, `purchase_order_id` FK, `variant_id` FK, `quantity` integer, `unit_cost` bigint(number), audit |

Enum shared `PURCHASE_ORDER_STATUSES = ["draft","ordered","received","cancelled"]`.
Registry: `purchase_order: ["create","read","update","delete"]`.

### 3.2 Aturan domain (`domain/purchasing/purchase-order.ts`, fungsi murni + test)

| Aturan | Error |
|---|---|
| Transisi: draft → ordered/cancelled; ordered → received/cancelled; received & cancelled terminal | `BusinessRuleError("invalid status transition")` |
| Isi (supplier, tanggal, item, catatan) hanya boleh diubah saat `draft`/`ordered` | `BusinessRuleError("purchase order can no longer be edited")` |
| Item tidak boleh kosong (kecuali dibuat lewat `/draft`), varian tidak boleh dobel | `BusinessRuleError("products must not be empty")` / `("duplicate product in items")` |
| `quantity` 1–100000, `unitCost` ≥ 0 | `BusinessRuleError("invalid quantity")` / `("invalid unit cost")` |
| `total_amount` = Σ quantity × unit_cost (dihitung backend) | - |
| PO `received` tidak boleh dihapus | `ConflictError("received purchase order cannot be deleted")` |

### 3.3 Use case dan endpoint (`/api/admin/purchase-orders`)

| `name` | Method & path | Catatan |
|---|---|---|
| `purchasing.purchase_order.create` | POST `/` | Status awal sesuai service lama (baca `createPurchaseOrder`). Nomor `PO-YYYYMM-NNNN` dari `order_date` |
| `purchasing.purchase_order.create_draft` | POST `/draft` | Boleh tanpa item |
| `purchasing.purchase_order.list` | GET `/` | Filter/sort lama |
| `purchasing.purchase_order.stats` | GET `/stats` | Bentuk lama |
| `purchasing.purchase_order.get` | GET `/:id` | Dengan item + varian + produk |
| `purchasing.purchase_order.update` | PATCH `/:id` | Bisa mengubah status dan/atau isi. Saat status **berubah menjadi** `received`: dalam UoW yang sama, `lockForUpdate` varian lalu append ledger `reason: "purchase_order"`, `reference_id: po.id`, `quantity` positif, `unit_cost` item, dan **perbarui `product_variants.capital_price`** hanya kalau service lama melakukannya (cek; kalau lama tidak, jangan) |
| `purchasing.purchase_order.delete` | DELETE `/:id` | Soft delete PO + item |

**Selesai jika:** migrasi `purchase_orders`; `bun run verify` hijau (semua aturan 3.2; received menambah stok
tepat satu kali walau PATCH `received` dikirim dua kali — yang kedua ditolak transisi). Commit:
`feat(backend): purchase order dan penerimaan stok`.

---

## 4. Tahap 4 — Webadmin Stocks

Salin `pages/stocks/*` → `presentation/pages/stocks/`:

| Komponen lama | Data baru |
|---|---|
| `StocksPage.tsx` (kartu stat) | `/admin/stocks/stats` |
| `SingleSkuAdjustCard.tsx` + `singleSkuAdjustSchema.ts` | `POST /admin/stocks/adjustments`; status SKU `GET /:sku/status` |
| `BulkUpdateCard.tsx`, `ImportStockCsvModal.tsx` | `POST /bulk-adjustments`, contoh `GET /bulk-adjustments/example` |
| `ReorderListCard.tsx` | `/reorder-list` |
| `RecentActivityCard.tsx`, `StockActivityTable.tsx`, `StockActivityModal.tsx` | `/adjustments/activity` |
| `stockData.ts`, `stockTypes.ts` | Kalau berisi data dummy: hapus dan ganti hook (K22); kalau hanya tipe/konstanta: salin |

**Selesai jika:** `bun run verify` hijau; parity: halaman lengkap dengan data, reorder list kosong, modal
import dengan hasil campuran, modal aktivitas; e2e `stocks.spec.ts`: adjust increase (sukses), decrease melebihi
stok (gagal), import CSV. Commit: `feat(webadmin): halaman stocks identik backpanel`.

---

## 5. Tahap 5 — Webadmin Purchasing

Salin `pages/purchasing/*` → `presentation/pages/purchasing/` (`PurchasingPage` dengan tab, `SuppliersTab`,
`SupplierModal`, `PurchaseOrdersTab`, `PurchaseOrderModal`, schema, `format.ts`). Pemilih produk di
`PurchaseOrderModal` memakai pencarian varian (12 §5). Tombol aksi disembunyikan sesuai permission.

**Selesai jika:** `bun run verify` hijau; parity: tab suppliers (isi dan kosong), modal supplier, tab PO
(isi dan kosong), modal PO create dan edit; e2e `purchasing.spec.ts`: buat supplier, buat PO 2 item, ubah ke
ordered lalu received → stok varian bertambah di `/products/:id`; hapus PO received (gagal). Perbarui status 13
di README. Commit: `feat(webadmin): halaman purchasing identik backpanel`.

## 6. Checklist pengujian manual

- [ ] Aktivitas stok menampilkan baris `SYSTEM` untuk penerimaan PO dan `ADJUSTMENT` untuk penyesuaian manual.
- [ ] Nomor PO bulan berikutnya mulai dari `0001`.

## 7. Di Luar Scope (JANGAN dikerjakan)

- Pemotongan stok POS/order sales/marketplace (15).
- Harga modal rata-rata tertimbang (FIFO/average): tidak ada di project lama.
