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

---

## 13 Tahap 3 — Purchase Order

Permission baru: `purchase_order: ["create","read","update","delete"]`. Enum: `PURCHASE_ORDER_STATUSES`
(`draft|ordered|received|cancelled`). DTO (`dto/purchasing.ts`): `PurchaseOrderDto`, `PurchaseOrderListItemDto`,
`PurchaseOrderItemDto`, `PurchaseOrderStatsDto`, `CreatePurchaseOrderRequest`,
`CreatePurchaseOrderDraftRequest`, `UpdatePurchaseOrderRequest`, `PurchaseOrderItemInput`.
Tanggal selalu string `YYYY-MM-DD`. Item memakai `variantId` (lama: `detailProductId`); array item tetap bernama `products`.

| Method & path | Permission | Catatan |
|---|---|---|
| POST `/admin/purchase-orders` `{ supplierId, orderDate, expectedDeliveryDate?, note?, products[≥1] }` | `purchase_order.create` | 201 `PurchaseOrderDto`, status awal `ordered`, nomor `PO-YYYYMM-NNNN` dari `orderDate` |
| POST `/admin/purchase-orders/draft` (sama, `products` opsional) | `purchase_order.create` | 201, status `draft` |
| GET `/admin/purchase-orders?search=&status=` | `purchase_order.read` | list `PurchaseOrderListItemDto` (terbaru dulu) |
| GET `/admin/purchase-orders/stats` | `purchase_order.read` | `{ onOrder, onOrderValue, totalSuppliers }` |
| GET `/admin/purchase-orders/:id` | `purchase_order.read` | `PurchaseOrderDto` (dengan `products[]`) |
| PATCH `/admin/purchase-orders/:id` | `purchase_order.update` | Ubah status dan/atau isi. `products` mengganti seluruh item. Status `received` menambah stok sekali (ledger `purchase_order`). Mengirim status yang sama pada draft/ordered dianggap edit biasa; pada received/cancelled → 400 `invalid status transition` |
| DELETE `/admin/purchase-orders/:id` | `purchase_order.delete` | `{ data: { id } }`; PO received → 409 `received purchase order cannot be deleted` |

Error 400 yang perlu ditampilkan: `invalid status transition`, `purchase order can no longer be edited`,
`products must not be empty`, `duplicate product in items`, `invalid quantity`, `invalid unit cost`,
`draft must have at least one product before ordering`, `expected delivery date must not be before order date`.
`DELETE /admin/suppliers/:id` kini 409 `supplier still has purchase orders` bila supplier punya PO.

---

## 14 Tahap 1 — Customer

Permission baru: `customer: ["create","read","update"]` (tanpa delete). Enum/tipe: `CUSTOMER_SEGMENTS`
(`vip|loyal|new|regular`), `CUSTOMER_SEGMENT_FILTERS` (`vip|loyal|new|all`), `CUSTOMER_SORTS`
(`ltv|totalOrder|lastOrderAt|joinedAt|name`). DTO (`dto/customer.ts`): `CustomerDto`, `CustomerListItemDto`,
`CustomerDetailDto`, `CustomerStatsDto`, `CreateCustomerRequest`, `UpdateCustomerRequest`.
Segmen dihitung saat dibaca (bukan kolom). `user_id` customer tidak pernah muncul di DTO.

| Method & path | Permission | Catatan |
|---|---|---|
| POST `/admin/customers` `{ name, email, phone }` | `customer.create` | 201 `CustomerDto`. Email disimpan lowercase. Duplikat → 409 `email already exists` / `phone already exists`. `name` pola `^[a-zA-Z][a-zA-Z .,'-]*$`, `phone` pola `^\+?[0-9][0-9 -]{6,18}$` (422 kalau salah) |
| GET `/admin/customers?search=&segment=&sort=&orderDir=&page=&limit=` | `customer.read` | list `CustomerListItemDto` (memuat `segment`). `segment` = `vip\|loyal\|new\|all` (nilai lain 422); default sort `joinedAt desc` |
| GET `/admin/customers/bulk` | `customer.read` | File CSV (bukan envelope), kolom `name,email,phone,total_order,lifetime_value,average_order,customer_segment,joined_at` |
| GET `/admin/customers/stats` | `customer.read` | `{ totalCustomers, vipCustomers, newThisMonth, avgLifetimeValue }` |
| GET `/admin/customers/:id?ordersPage=` | `customer.read` | `CustomerDetailDto` dengan `orders: { items: AdminOrderListItemDto[], meta }` (10 per halaman, terbaru dulu); 404 `customer not found` |
| PATCH `/admin/customers/:id` (min. 1 field; `internalNotes` boleh `null`) | `customer.update` | `CustomerDto`; duplikat 409 |

Perubahan order: `orders.customer_id` (nullable). Checkout user login menautkan/membuat customer di dalam transaksi
checkout (guest: `customer_id` null). Order menjadi `completed` menambah `total_order`, `lifetime_value`, `last_order_at`.
Catatan perilaku: kalau email/telepon checkout sudah dimiliki customer yang tertaut ke akun lain, order tetap dibuat
tanpa customer (backend lama akan error).
