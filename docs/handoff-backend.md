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
| POST `/admin/stocks/bulk-adjustments` multipart `file` (CSV `sku,adjustment_type,quantity,reason`, `adjustment_type` = `in`/`out`) | `stock.create` | 200 `{ data: StockBulkAdjustmentResultDto }` (kegagalan per baris ada di `results[].error`, bukan HTTP error). CSV kosong / kolom kurang / rusak → 400; di atas 10 MB → 413 `file too large` (K72) |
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

---

## 14 Tahap 2 — Diskon, validasi promo, checkout dengan promo

Permission baru: `discount: ["create","read","update","delete"]`. Enum: `DISCOUNT_TYPES` (`percentage|fixed_amount|free_shipping`),
`DISCOUNT_TARGETS` (8 nilai: `all_products|vip_customer|newsletter_subscribers|orders_over_10_million|collection|product|category|customer`),
`DISCOUNT_STATUSES` (disimpan: `active|inactive`), `DISCOUNT_DISPLAY_STATUSES` (tampil/filter: + `scheduled|expired`).
DTO (`dto/discount.ts`): `DiscountDto`, `DiscountListItemDto`, `DiscountStatsDto`, `CreateDiscountRequest`, `UpdateDiscountRequest`,
`PromoValidateRequest`, `PromoValidationResultDto`.
Perubahan DTO order: `CheckoutRequest.promoCode?`, `CheckoutResultDto.discountAmount`, `TrackOrderDto.discountAmount` (dan turunannya),
`AdminOrderDetailDto.discountCode` + `discountAmount`. Rumus: `total = subtotal - discountAmount + shippingAmount`.

| Method & path | Permission | Catatan |
|---|---|---|
| POST `/admin/discounts` | `discount.create` | 201 `DiscountDto`. Body: `code, discountType, discountValue, appliesToType, appliesToId?, startDate, endDate` (ISO date-time), `usageLimit?`, `status`. Kode disimpan uppercase + trim; duplikat 409 `discount code already exists`. `appliesToId` harus uuid |
| GET `/admin/discounts?search=&status=&page=&limit=` | `discount.read` | list `DiscountListItemDto`; `status` = `active\|inactive\|scheduled\|expired` (dihitung dari tanggal) |
| GET `/admin/discounts/stats` | `discount.read` | `{ totalActiveDiscounts, totalExpiringSoon (7 hari), totalRedemptions, totalRevenueImpact (Σ potongan order non-cancelled, 30 hari), statusCounts }` |
| GET `/admin/discounts/:id` | `discount.read` | `DiscountDto` (dengan `targetName`, `used`) |
| PATCH `/admin/discounts/:id` | `discount.update` | Merge: field yang tidak dikirim memakai nilai lama; aturan dicek terhadap hasil merge. Mengganti ke sasaran scope wajib mengirim `appliesToId: null` |
| DELETE `/admin/discounts/:id` | `discount.delete` | soft delete, `{ data: { id } }` |
| POST `/promo/validate` `{ code, items:[{sku, quantity}] }` | publik (guest/user) | `PromoValidationResultDto`; rate limit 30/menit/IP (429). Tidak membuat customer |

Error 400 promo: `promo code not found`, `promo code is not active`, `promo code is not yet valid`, `promo code has expired`,
`promo code usage limit reached`, `promo code is not applicable to this order`. Error 400 admin: `end date must be after start date`,
`percentage value must be between 1 and 100`, `fixed amount value must be greater than 0`, `applies_to_id is required for this target type`,
`applies_to_id is not allowed for this target type`; 404 `<product|category|collection|customer> not found`.

Checkout (`POST /checkout`): `promoCode` opsional. `used` = jumlah order non-cancelled yang memakai kode (membatalkan order mengurangi `used`).
Free shipping: `discountAmount` = ongkir. Item Midtrans mendapat baris `PROMO-<KODE>` bernilai negatif (sama dengan backend lama).
Sasaran `vip_customer` dan `newsletter_subscribers` bisa dipilih tetapi selalu "not applicable".

---

## 15 Tahap 1 — Perluasan schema order untuk semua kanal

Tidak ada endpoint baru. Enum baru di `@khena/shared`: `ORDER_CHANNELS` (`online|order_sales|pos|marketplace`), `PAYMENT_METHODS`
(`cash|transfer|debit|credit|qris`), `DELIVERY_TIME_SLOTS` (`morning|afternoon|evening`) beserta tipenya (`OrderChannel`, `PaymentMethod`, `DeliveryTimeSlot`).

Perubahan DTO (efek ke webadmin):
- `AdminOrderListItemDto.channel` dan `AdminOrderDetailDto.channel` sekarang `OrderChannel` (bukan literal `"online"`).
- `AdminOrderListItemDto.buyerEmail` dan `AdminOrderDetailDto.buyer.email/phone` bisa `null` (order POS/marketplace tanpa pembeli lengkap).
- `AdminOrderDetailDto` bertambah: `paymentMethod`, `cashierName`, `note`, `marketplaceName`, `deliveryDate` (`YYYY-MM-DD`), `deliveryTimeSlot`; semuanya `null` untuk order online.
- `AdminOrderDetailDto.shipping` tetap objek; untuk order tanpa alamat isinya string kosong.
- `TrackOrderDto`/`MyOrderDetailDto` tidak berubah (hanya order online yang bisa dilacak).

Aturan baru: pindah ke status yang sama ditolak 400 `order already in status <status>`. Pesan transisi lain tetap pesan 06 (lihat catatan laporan akhir).

---

## 15 Tahap 2 — Order admin, order sales, packing, cetak, ekspor

Permission baru: `order: ["create","read","update"]` (menambah `create`). Enum baru: `ORDER_SORTS` (`newest|oldest|total`),
`ORDER_STATUS_FILTERS` (= status + `awaiting_fulfillment`). DTO baru (`dto/order.ts`): `AdminOrderItemDto`, `AdminOrderStatsDto`,
`CreateManualOrderRequest`, `UpdateOrderDetailsRequest`, `MarkOrderPackedRequest`, `OrderCompanyDto`, `OrderInvoiceDto`,
`OrderShippingLabelDto`, `VariantSearchItemDto`. Perubahan: `AdminOrderListItemDto` + `marketplaceName`, `deliveryDate`;
`AdminOrderDetailDto.items` sekarang `AdminOrderItemDto[]` (`variantId`, `imageUrl`, `isPacked`, `unitCost`).

Semua di `/api/admin/orders`. Route statis terdaftar sebelum `/:id`.

| Method & path | Permission | Respons / catatan |
|---|---|---|
| GET `/?channel=&status=&paymentStatus=&search=&dateFrom=&dateTo=&sort=&page=&limit=` | `order.read` | list `AdminOrderListItemDto`; `status` boleh `awaiting_fulfillment` (pending + processing); `sort` default `newest` |
| GET `/stats` | `order.read` | `AdminOrderStatsDto`; revenue = Σ total order paid non-cancelled; `averageOrderValue` = revenue / totalOrders (0 kalau kosong) |
| GET `/bulk?ids=a,b` | `order.read` | **CSV (bukan envelope)**, kolom `ORDER_CSV_COLUMNS`; `ids` dipisah koma, maks 50 |
| GET `/invoice?ids=` | `order.read` | `{ data: OrderInvoiceDto[] }` (urutan = `ids`) |
| GET `/shipping-label?ids=` | `order.read` | `{ data: OrderShippingLabelDto[] }` (`totalItems`, `totalWeightGram`) |
| GET `/shipping-cost?postalCode=40115&items=SKU-A:2,SKU-B:1` | `order.create` | `{ data: { shippingCost, courierCode, courierService } }` |
| GET `/product-variants?search=` | `order.create` | `{ data: VariantSearchItemDto[] }` maks 20; varian `visible` produk `published` |
| POST `/` | `order.create` | 201 `AdminOrderDetailDto` (order sales). Body `CreateManualOrderRequest` |
| GET `/:id` | `order.read` | `AdminOrderDetailDto` |
| PATCH `/:id` | `order.update` | detail pengiriman/catatan; field yang tidak dikirim tidak berubah, `null` menghapus |
| PATCH `/:id/status` | `order.update` | tetap sama seperti 06 (`{ status, trackingNumber?, adminNote? }`) |
| PATCH `/:id/mark-as-packed` `{ itemId, isPacked }` | `order.update` | `AdminOrderDetailDto` |

Aturan order sales: nomor `SO-YYYYMM-NNNN`, status `pending`, `paymentStatus` `paid`, `isPacked` false, ledger `order_sales`, HPP varian disalin ke
`unitCost`. Ongkir: `shippingAmount` manual; kalau kosong dan `shipping.postalCode` ada, dihitung dari penyedia; selain itu 0. `promoCode` memakai
mesin promo 14. Pembatalan mengembalikan stok dengan alasan `order_sales_cancel`; status `completed` memperbarui statistik customer.
Error: 404 `customer not found`, `order not found`, `order item not found`; 400 `insufficient stock for <sku, sku>`, `items must not be empty`,
`duplicate product in items`, `product not available: <sku>`, `invalid date`, `delivery date must not be before order date`,
`cannot pack item on <status> order`, `cannot edit on <status> order`, `ids must not be empty`, `maximum 50 ids per request`, `invalid items`.
Pindah ke status yang sama: 400 `order already in status <status>`.

Catatan: order offline tidak punya alamat kirim, jadi `AdminOrderDetailDto.shipping` berisi string kosong; `buyer.email/phone` bisa `null`.

---

## 15 Tahap 3 — POS, delivery, marketplace

Tanpa migrasi (kolom sudah ada dari 15.1). Permission baru: `pos: ["create","read"]`, `delivery: ["read"]`, `marketplace: ["create","read","delete"]`.
DTO baru di `dto/order-channel.ts`: `CreatePosOrderRequest`, `PosOrderDto`, `DeliveryStatsDto`, `DeliveryItemDto`, `DeliveryDayDto`, `OverdueDeliveryDto`,
`LogMarketplaceOrderRequest`, `MarketplaceOrderDto`, `MarketplaceStatsDto`, `MarketplaceImportRowResultDto`, `MarketplaceImportResultDto`.

### POS (`/api/admin/pos`)

| Method & path | Permission | Respons / catatan |
|---|---|---|
| POST `/` `{ customerId?, items:[{sku,quantity}], paymentMethod, cashierName?, note?, promoCode? }` | `pos.create` | 201 `PosOrderDto`. Nomor `POS-YYYYMM-NNNN`, status `completed`, `paymentStatus` `paid`, ledger `pos`, `isPacked` null. Tanpa customer: pembeli "Walk-in customer". Dengan customer: statistik customer langsung naik. `cashierName` default `admin:<id>` |
| GET `/product-variants?search=` | `pos.read` | sama dengan `/admin/orders/product-variants` (`VariantSearchItemDto[]`) |

### Delivery (`/api/admin/deliveries`, permission `delivery.read`)

| Method & path | Respons |
|---|---|
| GET `/stats` | `{ data: { thisWeek, overdue } }` |
| GET `/?weekStart=YYYY-MM-DD` | `{ data: DeliveryDayDto[7] }` Senin-Minggu (Asia/Jakarta); `weekStart` di tengah minggu dinormalisasi ke Senin; kosong = minggu ini |
| GET `/overdue` | `{ data: OverdueDeliveryDto[] }` (`deliveryDate < hari ini`, `daysOverdue`) |

Order yang dihitung: `delivery_date` terisi dan status `pending|processing|shipped` (belum completed/cancelled). Lihat catatan [TANYA] di laporan akhir
(backend lama hanya menghitung `pending|processing` untuk overdue).

### Marketplace (`/api/admin/marketplace`)

| Method & path | Permission | Respons / catatan |
|---|---|---|
| GET `/template` | `marketplace.read` | **CSV** `marketplace,date,order_id,buyer_name,variant_sku,quantity,revenue` + 2 baris contoh |
| GET `/stats` | `marketplace.read` | `MarketplaceStatsDto` (`totalRevenue`, `totalOrders`, `uniqueSkus`, `channels[]`); order batal tidak dihitung |
| GET `/orders?marketplace=&page=&limit=` | `marketplace.read` | list `MarketplaceOrderDto` |
| GET `/product-variants?search=` | `marketplace.create` | sama dengan `/admin/orders/product-variants` (`VariantSearchItemDto[]`, maks 20); dipakai form catat order agar tidak butuh `pos.read` |
| POST `/log` | `marketplace.create` | 201 `MarketplaceOrderDto`. Body `LogMarketplaceOrderRequest` |
| POST `/import` (multipart `file`) | `marketplace.create` | 200 `MarketplaceImportResultDto`; maks 1000 baris; di atas 10 MB → 413 `file too large` (K72); satu order = satu transaksi |
| DELETE `/orders/:id` | `marketplace.delete` | 200 `{ data: { id } }`; soft delete order + item, stok kembali (`marketplace_cancel`) |

Aturan: nama marketplace disimpan lowercase; `orderId` dipakai sebagai nomor invoice (maks 30 karakter, unik lintas kanal); `revenue` = total baris,
harga satuan = revenue / quantity (harus habis dibagi); varian hidden/draft tetap boleh dicatat; ledger `marketplace`; status `completed`/`paid`.
Error: 409 `marketplace order already recorded` (nomor sama di marketplace sama), 409 `order id already in use` (nomor sama dipakai kanal/marketplace lain),
404 `sku not found: <daftar>`, 404 `marketplace order not found`, 400 `insufficient stock for <sku>`, `revenue must be divisible by quantity for <sku>`,
`invalid marketplace`, `order id is too long`, `buyer name is required`, `invalid csv file`, `csv file has no rows`, `too many rows`, `missing csv columns: ...`.
Hasil import per baris: `{ row (mulai 1), orderId, variantSku, status: "success"|"failed", error? }`.

## 16.1 CMS halaman (migrasi `0017_pages`)

Permission baru: `page: ["create","read","update"]`. Enum baru di `enums.ts`: `PAGE_STATUSES` (`draft|published`), `PAGE_SECTIONS` (peta page -> section yang dikenal).
DTO baru: `dto/page.ts` (`PageDto`, `PublicPageDto`) dan `dto/page-content.ts` (bentuk `data` per section: `PageContentMap`, `PageName`, `PageSectionName`, `AnyPageContent`).

Kombinasi page/section yang dikenal: `home` (mainHero, bottomHero, craftmanship, signatureCollection, designedForLife), `faq|care|shipping|returns` (items),
`assembly` (manuals), `contract` (projects).

### Admin (`/api/admin/pages`)

| Method & path | Permission | Respons / catatan |
|---|---|---|
| GET `/?page=` | `page.read` | `{ data: PageDto[] }` (tidak dipaginasi, himpunan kecil dan terbatas), termasuk draft |
| GET `/:id` | `page.read` | `{ data: PageDto }`; 404 `page not found` |
| POST `/` (multipart) | `page.create` | 201 `PageDto`. Field: `page`, `section`, `status`, `data` (JSON string), dan file apa pun yang dirujuk dari `data` dengan `"@file:<namaField>"` |
| PATCH `/:id` (multipart) | `page.update` | 200 `PageDto`. Semua field opsional; `data` MENGGANTIKAN seluruh isi (bukan merge); `page`/`section` tidak bisa diubah |
| POST `/uploads` | `page.update` | 201 `{ data: { uploadId, partSize } }`. Body `{ page, section, mimeType, sizeBytes }`; mulai upload bertahap (maks 500 MB, tidak untuk `catalogue/file`) |
| POST `/uploads/:id/parts` (multipart `partNumber`, `chunk`) | `page.update` | 200 `{ data: { partNumber, etag } }`; tiap part 10 MB kecuali yang terakhir |
| POST `/uploads/:id/complete` | `page.update` | 200 `{ data: { id } }`. Body `{ parts: [{ partNumber, etag }] }`; setelah itu dirujuk dari `data` dengan `"@upload:<uploadId>"` |
| DELETE `/uploads/:id` | `page.update` | 200 `{ data: { id } }`; membatalkan upload, atau membuang file yang belum dipakai section |

Aturan upload: gambar jpeg/png/webp maks 5 MB; section `assembly/manuals` juga menerima `application/pdf` maks 20 MB. Itu batas file yang ikut request Save;
yang lebih besar diunggah bertahap lewat `/uploads` sampai 500 MB (K70, K71), kecuali katalog PDF yang tetap satu request maks 50 MB. Tipe dideteksi dari isi (bukan `Content-Type` client).
Object key `pages/<page>/<section>/<id>.<ext>`. Objek lama yang tidak dirujuk lagi TIDAK dihapus dari storage. Di `data` yang dikirim, URL publik storage kita
(mis. hasil GET sebelumnya) boleh dikirim ulang apa adanya; backend mengembalikannya ke penanda internal `storage:`.
Catatan klien: Elysia mem-parse field multipart berisi JSON menjadi objek; backend menerima keduanya (string atau objek) untuk `data`.

Error: 400 `unknown page section`, `data is not valid JSON`, `invalid page data: <path>`, `no file uploaded for <field>`, `file not referenced in data: <fields>`,
`page and section cannot be changed`, `files require data`; 409 `page section already exists`; 413 `file too large`; 415 `unsupported file type`.
Upload bertahap: 400 `upload not found` (saat Save, `@upload:<id>` belum selesai atau milik section lain), 404 `upload not found` (endpoint `/uploads/:id`), 400 `invalid part number`.

### Publik

| Method & path | Respons |
|---|---|
| GET `/api/pages?page=&section=` | `{ data: PublicPageDto[] }` hanya `published`, gambar sudah berupa URL publik, tanpa autentikasi |

Seed `--sample` mengisi seluruh 11 section (status `published`, tanpa gambar; teks home dari fallback website lama, list lain kosong).

## 16.2 Karier, pesan kontak, lead, newsletter (migrasi `0018_careers_messages`)

Permission baru: `job: [create,read,update,delete]`, `department: [read]`, `employment_type: [read]`, `applicant: [read,delete]`, `inquiry: [read,update,delete]`,
`lead: [read,delete]`, `newsletter: [read,delete]`. Enum baru: `JOB_STATUSES` (`open|closed`). DTO baru di `dto/career.ts` (`NamedRefDto`, `JobDto`, `CreateJobRequest`,
`UpdateJobRequest`, `JobSummaryDto`, `PublicJobListItemDto`, `PublicJobDetailDto`, `AttachmentDto`, `ApplicantDto`, `PublicMessageDto`) dan `dto/inquiry.ts`
(`InquiryDto`, `LeadDto`, `CreateLeadRequest`, `NewsletterSubscriberDto`).

**PENTING (seed):** tabel `departments` dan `employment_types` TIDAK diisi seed. Backend lama tidak punya seed untuk keduanya (diisi manual di DB), jadi sesuai
instruksi saya berhenti dan bertanya ([TANYA] di laporan akhir). Selama kosong, `POST /admin/jobs` selalu 404 `department not found`.

Aturan umum: semua tabel baru memakai audit + soft delete. Baris dari pengunjung memakai actor `guest:<email lowercase>`. File privat (CV, lampiran pesan) disimpan di tabel
`attachments` dengan object key `attachments/<applicants|inquiries>/<id>.<ext>`; objeknya berada di bucket privat `S3_PRIVATE_BUCKET`, bukan bucket media (K67). TIDAK ADA URL publik, respons admin hanya memuat metadata
`{ fileName, mimeType, sizeBytes }` dan unduhan lewat backend. Batas file 5 MB; tipe dideteksi dari isi: CV = PDF/DOC/DOCX, lampiran pesan = PDF/DOC/DOCX/JPEG/PNG.
Hapus pelamar/pesan = soft delete baris + soft delete attachment + objek storage dihapus (data pribadi, sama dengan backend lama; gagal hapus objek hanya dicatat).
Semua POST publik dibatasi 120 permintaan/menit per IP (429), sama dengan `/api/logs`.

### Admin

| Method & path | Permission | Respons / catatan |
|---|---|---|
| GET `/api/admin/departments`, `/api/admin/employment-types` | `department.read` / `employment_type.read` | `{ data: NamedRefDto[] }` urut nama, tanpa paginasi |
| POST `/api/admin/departments`, `/api/admin/employment-types` | `department.create` / `employment_type.create` | 201 `{ data: NamedRefDto }`. Body `CreateNamedRefRequest` `{ name }` (1-120 karakter, dipangkas). 409 `department name already exists` / `employment type name already exists` (tanpa beda huruf) |
| PATCH `/api/admin/departments/:id`, `/api/admin/employment-types/:id` | `department.update` / `employment_type.update` | `{ data: NamedRefDto }`; body `UpdateNamedRefRequest`; 404 `department not found` / `employment type not found`; 409 nama duplikat milik baris lain |
| DELETE `/api/admin/departments/:id`, `/api/admin/employment-types/:id` | `department.delete` / `employment_type.delete` | soft delete, `{ data: { id } }`; 409 `department is in use` / `employment type is in use` selama masih ada lowongan aktif yang memakai |

Tambahan 16.2 (keputusan owner, menggantikan "tanpa seed"): permission baru `department.create|update|delete` dan `employment_type.create|update|delete` (permission `.read` sudah ada). Tanpa migration; seed tidak diperlukan, daftar diisi admin lewat endpoint di atas.
| POST `/api/admin/jobs` | `job.create` | 201 `JobDto`. Body `CreateJobRequest` (`jobTitle, departmentId, employmentTypeId, location, status, roleDescription, requirements, benefits?`); slug otomatis dari judul (`-2`, `-3` bila bentrok) |
| GET `/api/admin/jobs?page=&limit=&search=` | `job.read` | list `JobDto` (search: judul, lokasi, nama department) |
| GET `/api/admin/jobs/summary` | `job.read` | `{ data: { total, open, closed } }` |
| GET / PATCH / DELETE `/api/admin/jobs/:id` | `job.read` / `.update` / `.delete` | PATCH `UpdateJobRequest`; slug dibuat ulang hanya bila `jobTitle` berubah; DELETE = soft delete `{ data: { id } }` |
| GET `/api/admin/applicants?page=&limit=&job=&department=&employmentType=` | `applicant.read` | list `ApplicantDto` (`job` null untuk lamaran spontan / lowongan terhapus; `cv` metadata atau null; `createdAt` menggantikan `date` lama) |
| GET `/api/admin/applicants/:id/cv` | `applicant.read` | FILE (bukan envelope): `Content-Type` hasil deteksi isi, `Content-Disposition: attachment`. 404 `cv not found` / `file not found` |
| DELETE `/api/admin/applicants/:id` | `applicant.delete` | `{ data: { id } }` |
| GET `/api/admin/inquiries?page=&limit=&read=&starred=&replied=&search=` | `inquiry.read` | list `InquiryDto` (filter boolean `true`/`false`; search: nama, email, subjek) |
| GET `/api/admin/inquiries/:id` | `inquiry.read` | `InquiryDto` |
| GET `/api/admin/inquiries/:id/attachment` | `inquiry.read` | FILE; 404 `attachment not found` |
| POST `/api/admin/inquiries/:id/read` | `inquiry.update` | `InquiryDto`; `readAt` diisi sekali (idempoten) |
| POST `/api/admin/inquiries/:id/star` | `inquiry.update` | `InquiryDto`; toggle `starredAt` |
| POST `/api/admin/inquiries/:id/reply` | `inquiry.update` | `InquiryDto`; hanya mengisi `repliedAt` (menimpa), TIDAK mengirim email |
| DELETE `/api/admin/inquiries/:id` | `inquiry.delete` | `{ data: { id } }` |
| GET `/api/admin/leads?page=&limit=&search=`, DELETE `/:id` | `lead.read` / `lead.delete` | list `LeadDto`; search: nama, email, negara, industri |
| GET `/api/admin/newsletter-subscribers?page=&limit=&search=`, DELETE `/:id` | `newsletter.read` / `.delete` | list `NewsletterSubscriberDto`; search: email |

### Publik (tanpa login, tanpa CSRF; rate limit per IP)

| Method & path | Respons / catatan |
|---|---|
| GET `/api/careers?page=&limit=` | list `PublicJobListItemDto` (`id, slug, positionTitle, department, employmentType, location`), hanya `open` |
| GET `/api/careers/:idOrSlug` | `PublicJobDetailDto` (+ `roleDescription, requirements, benefits`); 404 `job not found` untuk closed/tidak ada |
| POST `/api/careers/apply` (multipart: `jobId?`, `name`, `email`, `phone`, `description?`, `cv?`) | 201 `{ data: { message: "application sent successfully" } }`. `jobId` kosong = lamaran spontan; `jobId` harus `open` (404 `job not found`). CV opsional (sama dengan lama). Nama field berubah dari lama: `message` -> `description`, `attachment` -> `cv` |
| POST `/api/inquiries` (multipart: `name`, `email`, `phone`, `subject`, `message`, `attachment?`) | 201 `{ data: { message: "inquiry sent successfully" } }` |
| POST `/api/leads` (JSON `CreateLeadRequest`) | 201 `{ data: { message: "request sent successfully" } }`; `privacyConsent` false -> 400 `privacy consent is required` |
| POST `/api/newsletter/subscribe` `{ email }` | SELALU 200 `{ data: { message: "subscribed successfully" } }`, juga untuk email yang sudah terdaftar (tanpa duplikat, tidak membocorkan keberadaan email) |

Error upload: 413 `file too large`, 415 `unsupported file type`, 400 `file is empty`. Catatan Elysia: ukuran file > 5 MB yang melewati skema multipart dijawab 422 oleh lapis skema
(`t.File maxSize`); 413 berasal dari pemeriksaan domain.

## 16.3 Dashboard dan tugas tertunda

Tanpa migration. Permission baru: `dashboard.read`. Enum baru di `@khena/shared`: `DASHBOARD_GROUPS` (`day|week|month`). DTO baru (`dto/dashboard.ts`): `DashboardDto`, `DashboardPendingDto`, `PendingBucketDto<T>` dan turunannya.

**Kontrak mengikuti backend lama dan `khena-backpanel/src/api/dashboard.ts` (keputusan owner). Revisi dari versi awal tahap ini: parameter `period`, field `lowStock`, bucket `overdueDeliveries`, dan `pendingTasks.ordersAwaitingAction`/`overdueDeliveries` DIHAPUS.**

| Method & path | Permission | Respons / catatan |
|---|---|---|
| GET `/api/admin/dashboard?start_date=&end_date=&group_by=` | `dashboard.read` | `{ data: DashboardDto }`: `period {startDate,endDate,groupBy}`, `totalRevenue`, `totalOrders`, `totalNewCustomers`, `totalContactMessages`, `salesOverview[{period,revenue,orders}]` (SEMUA bucket terisi, kosong = 0), `recentOrders` (5), `topProducts` (5), `pendingTasks` |
| GET `/api/admin/dashboard/pending?limit=` | `dashboard.read` | `{ data: DashboardPendingDto }`: lima bucket `{ total, items }`: `orderAwaitingAction`, `outOfStockProducts`, `lowStockProducts`, `unreadMessages`, `draftProducts` (`limit` 1-50, bawaan 5) |

Kontrak (sama dengan backpanel lama):
- Query param SNAKE_CASE: `start_date`, `end_date` (`YYYY-MM-DD`), `group_by` (`day|week|month`). Semua opsional: `end_date` bawaan hari ini, `start_date` bawaan `end_date - 29 hari`, `group_by` bawaan `day`. Tidak ada param `period`; preset (minggu/bulan/kuartal/tahun) dihitung di klien, seperti `rangeForPeriod` backpanel.
- Rentang terbalik / tanggal invalid = 400 `BAD_REQUEST`. Tambahan baru: rentang > 400 bucket = 400 `date range is too large for the chosen grouping`.
- Pendapatan, jumlah order, `salesOverview`, dan `topProducts` HANYA dari order berstatus `completed`.
- `salesOverview[].period`: tanggal hari / Senin minggu (`group_by=week`) / tanggal 1 bulan (`YYYY-MM-DD`). Awal minggu pada bucket = Senin. Tanggal dihitung di kalender Asia/Jakarta (lama: UTC).
- `recentOrders[]`: `id, invoiceNumber, orderDate (ISO), customerName (string|null), total, status, createdVia` (nilai `createdVia` = `ORDER_CHANNELS`: online/order_sales/pos/marketplace). Semua status, tanpa pos/marketplace.
- `topProducts[]`: `detailProductId` (ID varian), `sku, productName, colorName, quantitySold, revenue, imageUrl`.
- `pendingTasks`: `orderAwaitingFulfillment` (pending+processing), `outOfStockProducts`, `lowStockProducts`, `unreadMessages`, `draftProducts`. Tidak mengikuti filter tanggal.
- Bucket pending: `orderAwaitingAction[]` `{id, invoiceNumber, orderDate, customerName, total, status}` (`pending` = perlu diproses, `processing` = perlu dikirim; tanpa `createdVia`); stok `{detailProductId, sku, productName, quantity, minStockAlert (number|null), imageUrl}`; `unreadMessages[]` `{id, name, email, subject, createdAt}`; `draftProducts[]` `{id, name, baseSku, updatedAt}`.


## 15.x Perubahan pesan error transisi status order (keputusan owner)

Pesan error `PATCH /admin/orders/:id/status` (domain `assertCanTransition`) diganti mengikuti instruksi 15. Semua tetap 400 `BAD_REQUEST`. Pemetaan error webadmin (`error-message.ts`) perlu diperbarui:

| Pesan lama | Pesan baru |
|---|---|
| `cannot change status from <A> to <B>` | `invalid status transition` |
| `unpaid order can only be cancelled` | `online order has not been paid` |
| `tracking number is required` | `tracking number is required to ship order` |

Tidak berubah: `order already in status <status>`. Kondisi tidak berubah (order yang belum `paid` hanya boleh ke `cancelled`).

## 17.x Storefront: jumlah produk per kategori dan wishlist (keputusan owner)

### Jumlah produk per kategori

| Method & path | Respons |
|---|---|
| GET `/api/categories/product-counts` | `{ data: [{ slug, productCount }], meta }` (`PublicCategoryProductCountDto`), tanpa login |

Satu panggilan menggantikan satu `GET /products?category=<slug>&limit=1` per kategori di `/categories` webclient. Memuat semua kategori
`published` pada room type aktif (kategori kosong bernilai 0), urut slug. Syarat tayang sama dengan `GET /products` (produk `published`,
kategori `published`, room type aktif, minimal satu varian `visible`), jadi angkanya sama dengan `meta.total` daftar produk per kategori.
Tidak dipaginasi (himpunan kecil): `meta` selalu `page: 1`, `limit: max(jumlah, 1)`.

### Wishlist hanya produk yang tayang

`GET /api/wishlists` hanya menghitung (`meta.total`) dan menampilkan produk yang masih layak tayang. Penyaringan dilakukan sebelum paginasi, jadi
halaman tidak bolong. Produk yang di-unpublish atau dihapus setelah disimpan tetap ada di tabel dan muncul lagi bila tayang kembali.
`WishlistRepository.listByUser` (berpaginasi) diganti `listAllByUser`. Status `404` untuk produk yang tidak ada (backend lama `400`) dibiarkan.

---

## 29 Captcha (Cloudflare Turnstile)

Endpoint berikut wajib menerima header `X-Captcha-Response` (konstanta `CAPTCHA_TOKEN_HEADER` di `@khena/shared`) berisi token
Turnstile. Satu token hanya berlaku untuk satu request, termasuk percobaan ulang.

`POST /api/inquiries`, `/api/careers/apply`, `/api/leads`, `/api/newsletter/subscribe`, `/api/checkout`,
`/api/auth/sign-in/email`, `/api/auth/sign-up/email`, `/api/auth/request-password-reset`, `/api/admin/auth/sign-in/email`.

| Kode | HTTP | Arti |
|---|---|---|
| `CAPTCHA_FAILED` | 403 | Token kosong, kedaluwarsa, sudah dipakai, atau ditolak: minta token baru |
| `CAPTCHA_UNAVAILABLE` | 503 | Verifikasi tidak bisa dilakukan: request ditolak, coba lagi nanti |

Endpoint better-auth memakai format aslinya (`{ code, message }`, tanpa envelope); endpoint lain memakai envelope error.
