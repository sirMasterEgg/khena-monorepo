# 15 — Order Lanjutan: Orders, Order Sales, POS, Delivery, Marketplace (Backend + Webadmin)

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **14**.
- Pola yang dipakai ulang: order + transisi status [06 §2.2](06-backend-checkout-order.md#22-domain-srcdomainorder-fungsi-murni--test-lengkap),
  checkout UoW [06 §3.2](06-backend-checkout-order.md#32-ordercheckoutcreate--checkoutusecase), ongkir
  [06 §3.1](06-backend-checkout-order.md#31-ordershippingquote--calculateshippingusecase), customer & promo [14](14-customer-diskon.md),
  ledger + reason baru [13 §0](13-stok-supplier-purchase-order.md#0-ringkasan), CSV per baris [13 §1.2](13-stok-supplier-purchase-order.md#12-use-case-dan-endpoint-apiadminstocks-ikuti-stockservicets--repository-lama).
- Referensi lama:
  - Backend: `../khena-backend/src/services/{order-sales,point-of-sale,delivery,marketplace,shipping-helpers}.service.ts`,
    `src/controllers/{order-sales,point-of-sale,delivery,marketplace}.controller.ts`, `src/models/sales-order.model.ts`.
  - Webadmin: `../khena-backpanel/src/pages/{orders,pos,deliveries,marketplace}/*`, `src/api/{orderSales,pointOfSales,deliveries,marketplace}.ts`.
- Keputusan owner: **K27** (satu tabel `orders`), K18–K23, K28.

## 0. Ringkasan

| Lama (`sales_orders.created_via`) | Monorepo `orders.channel` | Invoice | Status awal | `payment_status` |
|---|---|---|---|---|
| `online` | `online` (06, sudah ada) | `WEB-YYYYMM-NNNN` | `pending` | dari Midtrans |
| `order_sales` | `order_sales` | `SO-YYYYMM-NNNN` | `pending` | `paid` |
| `pos` | `pos` | `POS-YYYYMM-NNNN` | `completed` | `paid` |
| `marketplace` | `marketplace` | `order_id` dari marketplace (unik) | `completed` | `paid` |

Semua nomor berurutan memakai `invoice_sequences` (prefix `SO`/`POS`), bukan `max()` seperti lama.

Endpoint lama `/admin/order-sales/*` **digabung** ke `/api/admin/orders/*` (endpoint 06 diperluas).
Endpoint POS di `/api/admin/pos/*`, delivery `/api/admin/deliveries/*`, marketplace `/api/admin/marketplace/*`.

Halaman webadmin:

| Route | File lama | Permission |
|---|---|---|
| `/orders`, `/orders/:id` | `pages/orders/{OrdersList,OrderDetail,OrderRowActions,StatusMenu,ShipOrderModal,PackChecklist,PrintDocumentModal,format,orderTypes}` | `order.read` (aksi `order.update`) |
| `/order-sales` | `pages/orders/{OrderSales,OrderCreatedModal,orderSalesSchema,addressSuggestions}` | `order.create` |
| `/pos` | `pages/pos/*` | `pos.create` |
| `/deliveries` | `pages/deliveries/*` | `delivery.read` |
| `/marketplaces` | `pages/marketplace/*` | `marketplace.read` (aksi `marketplace.create`/`.delete`) |

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- Registry: `order` tambah `"create"`; baru `pos: ["create","read"]`, `delivery: ["read"]`,
  `marketplace: ["create","read","delete"]`.
- Metode bayar manual: `PAYMENT_METHODS = ["cash","transfer","debit", ...]` persis daftar di
  `../khena-backend/src/controllers/point-of-sale.controller.ts` + `"marketplace"` untuk channel marketplace;
  online tetap memakai `payment_type` Midtrans.
- Slot delivery: `DELIVERY_TIME_SLOTS = ["morning","afternoon","evening"]`.
- Stok **selalu** dipotong dengan `lockForUpdate` di UoW (lama tidak mengunci).

---

## 1. Tahap 1 — Schema order diperluas

| Tabel | Perubahan |
|---|---|
| `orders` | `channel` nilai baru (enum shared `ORDER_CHANNELS = ["online","order_sales","pos","marketplace"]`). Tambah: `payment_method` varchar(30) null, `cashier_name` varchar(255) null, `note` text null, `marketplace_name` varchar(50) null, `delivery_date` date null, `delivery_time_slot` varchar(30) null. Kolom yang hanya relevan untuk online menjadi **nullable** lewat `ALTER COLUMN ... DROP NOT NULL` (bukan drop kolom): `buyer_email`, `buyer_phone`, `shipping_address`, `shipping_city`, `shipping_province`, `shipping_postal_code`, `payment_provider`, `tracking_token_hash`. Domain order memvalidasi: channel `online` **wajib** semua kolom itu |
| `order_items` | Tambah `is_packed` boolean **null tanpa default** (null = tidak relevan/POS & marketplace; false/true = order sales & online), `unit_cost` bigint(number) null (snapshot `capital_price`) |

Index baru: `(channel, order_date)`, `delivery_date` (partial where not null), partial unique
`(marketplace_name, invoice_number)` where channel = marketplace.

Aturan domain baru (`domain/order/`, fungsi murni + test):

| Aturan | Error |
|---|---|
| Transisi tetap (06): pending → processing/cancelled; processing → shipped/cancelled; shipped → completed/cancelled | `BusinessRuleError("invalid status transition")` |
| Status sama dengan sekarang | `BusinessRuleError("order already in status <status>")` |
| Online belum `paid` tidak boleh ke processing/shipped/completed | `BusinessRuleError("online order has not been paid")` |
| Ke `shipped` wajib `trackingNumber` | `BusinessRuleError("tracking number is required to ship order")` (cek teks lama) |
| Pack item: order `completed`/`cancelled` ditolak | `BusinessRuleError("cannot pack item on <status> order")` |
| Edit detail (delivery, catatan): order `completed`/`cancelled` ditolak | `BusinessRuleError("cannot edit <status> order")` |
| Item kosong / SKU dobel | `("items must not be empty")` / `("duplicate product in items")` |

Pembatalan (semua channel kecuali marketplace yang memakai hapus): kembalikan stok di UoW yang sama dengan
reason pasangan (`order_cancel`, `order_sales_cancel`, …). Completed → statistik customer (14 §1.3).

**Selesai jika:** migrasi `orders_channels`; `bun run verify` hijau (test lama 06 tetap hijau + aturan baru).
Commit: `feat(backend): perluasan schema order untuk semua channel`.

---

## 2. Tahap 2 — Order admin + order sales (backend)

Ikuti `order-sales.service.ts` lama. Semua di `/api/admin/orders`:

| `name` | Method & path | Permission | Catatan |
|---|---|---|---|
| `order.order.list` | GET `/` | `order.read` | Diperluas: filter `channel`, `status`, `paymentStatus`, `search`, tanggal, sort lama; item ringkas bentuk lama (termasuk channel dan jumlah item) |
| `order.order.stats` | GET `/stats` | `order.read` | Bentuk lama |
| `order.order.get` | GET `/:id` | `order.read` | Detail lama: item + gambar varian, customer, diskon, delivery, status packing |
| `order.order.create_manual` | POST `/` | `order.create` | Order sales: `{ customerId, orderDate, items: [{ sku, quantity }], shipping{...}?, shippingAmount?, paymentMethod, deliveryDate?, deliveryTimeSlot?, deliveryNotes?, note?, promoCode? }`. UoW: lock varian, cek stok (`insufficient stock for <sku>`), nomor SO, insert order + item (`is_packed: false`), ledger `order_sales`, promo (mesin 14) |
| `order.order.update_status` | PATCH `/:id/status` `{ status, trackingNumber? }` | `order.update` | Mengganti endpoint status 06 (path lama 06 tetap diterima kalau berbeda; jangan memutus webclient/e2e) |
| `order.order.update_details` | PATCH `/:id` `{ deliveryDate?, deliveryTimeSlot?, deliveryNotes?, note?, adminNote? }` | `order.update` | |
| `order.order.mark_packed` | PATCH `/:id/mark-as-packed` `{ itemId, isPacked }` | `order.update` | |
| `order.order.export_csv` | GET `/bulk?ids=` (maks 50) | `order.read` | Kolom `ORDER_CSV_COLUMNS` lama |
| `order.order.invoices` | GET `/invoice?ids=` (maks 50) | `order.read` | Data cetak invoice (JSON envelope; render di frontend seperti lama) |
| `order.order.shipping_labels` | GET `/shipping-label?ids=` (maks 50) | `order.read` | Data label + berat total (gram, 11 §5.3) |
| `order.order.shipping_cost` | GET `/shipping-cost?postalCode=&items=` | `order.create` | Memakai port ongkir 06 |
| `order.order.search_variants` | GET `/product-variants?search=` | `order.create` | Varian visible + stok + gambar, untuk form order sales & POS |

`ids` lebih dari 50 → `BusinessRuleError("maximum 50 ids per request")`; kosong → `("ids must not be empty")`.

**Selesai jika:** `bun run verify` hijau; integration test: create manual memotong stok, cancel mengembalikan.
Commit: `feat(backend): order sales, packing, cetak, dan ekspor order`.

---

## 3. Tahap 3 — POS, delivery, marketplace (backend)

### 3.1 POS (`/api/admin/pos`, ikuti `point-of-sale.service.ts`)

| Method & path | Permission | Aturan |
|---|---|---|
| POST `/` `{ customerId?, items, paymentMethod, cashierName?, note?, promoCode? }` | `pos.create` | Nomor `POS-…`; status `completed`; `is_packed` null; ledger `pos`; statistik customer langsung diperbarui kalau ada customer. `orderDate` = hari ini (Asia/Jakarta) |
| GET `/product-variants?search=` | `pos.read` | Sama dengan 2 (`search_variants`) |

### 3.2 Delivery (`/api/admin/deliveries`, ikuti `delivery.service.ts`)

GET `/stats` (`thisWeek`, `overdue`), GET `/?weekStart=YYYY-MM-DD` (order dengan `delivery_date` di minggu itu,
Senin–Minggu Asia/Jakarta), GET `/overdue` (delivery_date < hari ini dan status belum `completed`/`cancelled`).
Permission `delivery.read`. Gunakan port `Clock`.

### 3.3 Marketplace (`/api/admin/marketplace`, ikuti `marketplace.service.ts`)

| Method & path | Permission | Aturan |
|---|---|---|
| GET `/template` | `marketplace.read` | CSV kolom `marketplace,date,order_id,buyer_name,variant_sku,quantity,revenue` |
| GET `/stats` | `marketplace.read` | Bentuk lama per marketplace |
| GET `/orders` | `marketplace.read` | List order channel marketplace |
| POST `/log` | `marketplace.create` | Satu order manual (`LogOrderModal`). `order_id` sudah ada → `ConflictError("marketplace order already recorded")` (lama berbahasa Indonesia; diterjemahkan). SKU tidak ada → `NotFoundError("sku not found: <list>")` |
| POST `/import` | `marketplace.create` | CSV: baris dikelompokkan per `order_id`; satu order satu UoW; hasil per baris seperti lama. `revenue` = harga satuan × qty yang tercatat (bukan harga varian) — ikuti lama |
| DELETE `/orders/:id` | `marketplace.delete` | Soft delete order + kembalikan stok (`marketplace_cancel`) |

`marketplace_name` dinormalisasi lowercase (`marketplaceChannels.ts` lama).

**Selesai jika:** migrasi (kalau ada); `bun run verify` hijau (test POS potong stok + statistik customer;
overdue memakai `FakeClock`; import CSV campuran). Commit: `feat(backend): pos, delivery, dan marketplace`.

---

## 4. Tahap 4 — Webadmin Orders dan Order Sales

Salin file pada tabel Ringkasan. Detail:

- `OrdersList.tsx`: menggantikan `OrdersPage` 07. Aksi baris (`OrderRowActions`, `StatusMenu`, `ShipOrderModal`)
  memanggil `update_status`. Ekspor & cetak memakai `ids` terpilih.
- `PrintDocumentModal.tsx`: render invoice / label dari data `GET /invoice` / `/shipping-label`, cetak lewat
  `window.print()` persis lama.
- `OrderDetail.tsx` (745 baris): `PackChecklist` → `mark_packed`.
- `OrderSales.tsx`: form order manual; `CustomerPickerModal` dari 14; ongkir `GET /shipping-cost`;
  `OrderCreatedModal` setelah sukses.
- `addressSuggestions.ts`: kalau berisi data hardcode alamat contoh (bukan dari API), salin apa adanya
  (itu teks bantu, bukan data bisnis).

**Selesai jika:** `bun run verify` hijau; parity: orders list (semua channel, kosong, filter), detail online
paid, detail order sales dengan checklist packing, modal kirim, modal cetak invoice & label, form order sales
kosong dan terisi, modal order dibuat; e2e `orders.spec.ts` (ditulis ulang) + `order-sales.spec.ts`: buat order
sales (sukses), stok kurang (gagal), proses → kirim tanpa resi (gagal) → kirim dengan resi → selesai. Commit:
`feat(webadmin): halaman orders dan order sales identik backpanel`.

---

## 5. Tahap 5 — Webadmin POS, Deliveries, Marketplaces

| Halaman | File lama | Catatan |
|---|---|---|
| `/pos` | `PointOfSalePage`, `ProductCard`, `CartItemRow`, `TakePaymentModal`, `ReceiptModal`, `posTypes`, `format` | Keranjang POS adalah state lokal halaman (bukan localStorage) seperti lama |
| `/deliveries` | `DeliveriesPage`, `DeliveryRow`, `weeks.ts` | `weeks.ts` = fungsi murni minggu, salin |
| `/marketplaces` | `MarketplacesPage`, `ChannelCard`, `HowItWorksCard`, `MarketplaceOrdersCard`, `LogOrderModal`, `logOrderSchema`, `marketplaceChannels` | Import CSV & template lewat hook |

**Selesai jika:** `bun run verify` hijau; parity: POS kosong, POS dengan 3 item, modal bayar, struk; deliveries
minggu ini (isi & kosong) + overdue; marketplaces (stat, daftar order, modal log); e2e `pos.spec.ts`
(transaksi tunai sukses, stok kurang gagal), `deliveries.spec.ts`, `marketplaces.spec.ts` (log order, order_id
duplikat gagal, import CSV). Perbarui status 15 di README. Commit:
`feat(webadmin): halaman pos, deliveries, dan marketplaces identik backpanel`.

## 6. Checklist pengujian manual

- [ ] Order online belum dibayar tidak bisa diproses dari webadmin (notifikasi error).
- [ ] POS dengan customer menaikkan `total_order` customer.
- [ ] Hapus order marketplace mengembalikan stok.
- [ ] Cetak 3 invoice sekaligus menampilkan 3 halaman pada pratinjau cetak browser.

## 7. Di Luar Scope (JANGAN dikerjakan)

- Integrasi API marketplace sungguhan (lama hanya CSV/manual).
- Refund parsial (lama: refund = cancel).
- Printer struk thermal khusus.
