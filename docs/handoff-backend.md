# Handoff Backend → Frontend (instruksi 13–16)

Dokumen ini di-append per tahap backend. Semua endpoint di bawah `/api`, memakai envelope 00 §4
(`{ data }`, list `{ data, meta }`, error `{ error: { code, message, details } }`), cookie admin
`khena-admin.session_token` + header `X-CSRF-Token` untuk method mutasi. Tipe ada di `@khena/shared`.
List selalu menerima `page` (default 1) dan `limit` (default 20, maks 100).

---

## 13 Tahap 1 — Stok

Permission: `stock.read`, `stock.create` (sudah ada). Enum baru di `@khena/shared`:
`STOCK_MOVEMENT_REASONS` + `purchase_order`, `pos`, `order_sales`, `marketplace`, `marketplace_cancel`,
`order_sales_cancel`. DTO baru (`dto/stock.ts`): `StockAdjustmentRequest`, `StockAdjustmentResultDto`,
`StockBulkAdjustmentResultDto`, `StockStatsDto`, `StockActivityItemDto`, `StockReorderItemDto`,
`StockVariantStatusDto`, konstanta `STOCK_ACTIVITY_SOURCES`, `STOCK_REORDER_STATUSES`, `STOCK_ADJUSTMENT_TYPES`.

| Method & path | Permission | Respons |
|---|---|---|
| POST `/admin/stocks/adjustments` `{ sku, adjustmentType: "increase"\|"decrease", quantity 1–100000, reason? ≤500 }` | `stock.create` | 201 `{ data: StockAdjustmentResultDto }`. 404 SKU tidak ada; 400 `insufficient stock for <sku>` |
| POST `/admin/stocks/bulk-adjustments` multipart `file` (CSV `sku,adjustment_type,quantity,reason`, `adjustment_type` = `in`/`out`) | `stock.create` | 200 `{ data: StockBulkAdjustmentResultDto }` (kegagalan per baris ada di `results[].error`, bukan HTTP error). CSV kosong / kolom kurang / rusak → 400 |
| GET `/admin/stocks/bulk-adjustments/example` | `stock.read` | **File CSV** (`stock-adjustments-example.csv`), bukan envelope |
| GET `/admin/stocks/adjustments/activity?source=ADJUSTMENT\|SYSTEM` | `stock.read` | list `StockActivityItemDto` (terbaru dulu). `reason` = catatan bebas, `reasonCode` = enum alasan |
| GET `/admin/stocks/stats` | `stock.read` | `StockStatsDto` `{ totalSku, totalInventory, totalOutOfStock, totalRunningLow, totalUpdatesToday, stockValue }` |
| GET `/admin/stocks/reorder-list?status=OUT_OF_STOCK\|RUNNING_LOW` | `stock.read` | list `StockReorderItemDto` (`imageUrl` string URL atau null; BUKAN objek media seperti lama) |
| GET `/admin/stocks/:sku/status` | `stock.read` | `StockVariantStatusDto` `{ id, sku, name: "<produk> - <warna>", inStock }`; 404 |

Catatan: endpoint per varian `POST /admin/variants/:id/stock-adjustments` (05) tetap ada.
Default `limit` 20 (lama 10): kirim `limit=10` bila UI lama memakai 10.

---

## 13 Tahap 2 — Supplier

Permission baru di `PERMISSION_REGISTRY`: `supplier: ["create","read","update","delete"]`.
DTO: `SupplierDto`, `CreateSupplierRequest`, `UpdateSupplierRequest` (`dto/purchasing.ts`).

| Method & path | Permission | Respons |
|---|---|---|
| POST `/admin/suppliers` `{ name, contactPerson?, phone?, email?, note? }` | `supplier.create` | 201 `SupplierDto`. Nama sudah ada (case-insensitive) → 409 `supplier already exists`. `phone` pola `^\+?[0-9][0-9 -]{6,18}$` (422 kalau salah); `email` disimpan lowercase |
| GET `/admin/suppliers?search=&page=&limit=` | `supplier.read` | list `SupplierDto` (terbaru dulu; search di nama/kontak/email/telepon) |
| GET `/admin/suppliers/:id` | `supplier.read` | `SupplierDto`; 404 |
| PATCH `/admin/suppliers/:id` (min. 1 field; field nullable boleh `null`) | `supplier.update` | `SupplierDto` |
| DELETE `/admin/suppliers/:id` | `supplier.delete` | `{ data: { id } }` |
