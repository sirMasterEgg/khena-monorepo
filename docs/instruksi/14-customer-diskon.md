# 14 — Customer & Diskon/Promo (Backend + Webadmin)

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **13**.
- Pola yang dipakai ulang: checkout UoW [06 §3.2](06-backend-checkout-order.md#32-ordercheckoutcreate--checkoutusecase),
  use case admin order [06 §3.5](06-backend-checkout-order.md#35-use-case-admin), halaman identik [10 §0](10-fondasi-paritas-ui.md#cara-kerja-identik-100-di-seri-1017).
- Referensi lama:
  - Backend: `../khena-backend/src/services/{customer,discount,promo,public-checkout}.service.ts`,
    `src/repositories/customer.repository.ts` (query segmen), `src/repositories/discount.repository.ts`
    (stats, usage), `src/repositories/public/promo.repository.ts`, `src/models/{customer,discount}.model.ts`.
  - Webadmin: `../khena-backpanel/src/pages/customers/*`, `src/pages/discounts/*`, `src/api/{customers,discounts}.ts`.
- Keputusan owner: K18–K23, K27, K28.

## 0. Ringkasan

| Hal | Aturan monorepo |
|---|---|
| Segmen customer | **Dihitung saat dibaca** (tidak disimpan), urutan cek: `vip` kalau `lifetime_value ≥ 100.000.000`; `loyal` kalau ≥ 3 order `completed` dalam 12 bulan terakhir; `new` kalau `joined_at` ≤ 30 hari lalu; selain itu `regular`. Sama dengan CASE di `customer.repository.ts` lama |
| Statistik customer | `total_order`, `lifetime_value`, `last_order_at` diperbarui saat order berubah menjadi `completed` (dalam UoW perubahan status). POS (15) langsung `completed` |
| Tautan user ↔ customer | `resolveCustomerForUser` lama: cari customer dengan `user_id`; kalau tidak ada, customer **tanpa** user dengan email sama → tautkan; lalu telepon sama → tautkan; kalau tidak ada, buat baru. Dipanggil saat checkout user login (di dalam UoW checkout) |
| Status diskon | Disimpan `active`/`inactive`; `scheduled`/`expired` dihitung dari tanggal saat dibaca (`resolveStatus` lama) |
| `used` diskon | Jumlah order yang memakai diskon dengan status **selain** `cancelled` (keputusan: konsisten dengan validasi, lihat 09 §2) |
| Sasaran diskon | `all_products`, `product`, `category`, `collection`, `customer`, `orders_over_10_million` (subtotal ≥ 10.000.000). `vip_customer` dan `newsletter_subscribers` **boleh dipilih** di UI (seperti lama) tetapi validasi selalu "not applicable" (sama dengan lama; fitur penuh di 09 usulan 19) |
| Free shipping | `discountAmount` dihitung setelah ongkir: potongan = ongkir |

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- Kode diskon disimpan **uppercase** dan di-trim. Partial unique `code`.
- Mesin promo hanya ada di **satu** tempat (`domain/promo/evaluate-promo.ts` fungsi murni + use case yang
  menyiapkan datanya), dipakai validasi publik dan checkout.

---

## 1. Tahap 1 — Backend customer

### 1.1 Tabel dan perubahan

| Tabel | Kolom |
|---|---|
| `customers` (baru) | `id`, `name` varchar(255), `email` varchar(320) (lowercase), `phone` varchar(20), `total_order` integer default 0, `lifetime_value` bigint(number) default 0, `last_order_at` timestamptz null, `joined_at` timestamptz, `internal_notes` text null, `user_id` text FK `auth_users` null, audit. Partial unique `email`, partial unique `phone`, partial unique `user_id` where not null |
| `orders` | Tambah `customer_id` uuid FK `customers` null + index |

Registry: `customer: ["create","read","update"]` (tanpa delete, sama dengan lama).

### 1.2 Use case dan endpoint (`/api/admin/customers`)

| `name` | Method & path | Aturan |
|---|---|---|
| `customer.customer.create` | POST `/` | Email/telepon duplikat → `ConflictError("email already exists")` / `("phone already exists")`. `joined_at` = sekarang |
| `customer.customer.list` | GET `/` | Filter `search`, `segment` (`vip`/`loyal`/`new`), sort lama (`ltv`, `name`, …), paginasi; item memuat `segment` |
| `customer.customer.export_csv` | GET `/bulk` | CSV kolom persis lama (termasuk `customer_segment`), tanpa paginasi. Respons file (K29) |
| `customer.customer.stats` | GET `/stats` | Bentuk lama |
| `customer.customer.get` | GET `/:id` | Detail + segmen + daftar order customer (ringkas, terbaru dulu, paginasi query `ordersPage`) |
| `customer.customer.update` | PATCH `/:id` | Duplikat → 409 seperti create |

Fungsi domain `resolveCustomerSegment(input, now)` + test untuk setiap cabang. Repository boleh menghitung
segmen di SQL (lebih cepat untuk filter), tetapi **test** use case memakai fungsi domain lewat fake.

### 1.3 Integrasi order

1. `CheckoutUseCase` (06): kalau actor `user`, panggil `resolveCustomerForUser` di dalam UoW dan isi
   `orders.customer_id`. Guest: `customer_id` null (sama dengan lama).
2. Use case ubah status order admin (06 §3.5): saat status berubah menjadi `completed` dan `customer_id` ada →
   `total_order + 1`, `lifetime_value + order.total`, `last_order_at = greatest(last_order_at, order_date)`.
   Kalau status dari `completed` tidak bisa berubah lagi (terminal), tidak perlu pengurangan.

**Selesai jika:** migrasi `customers`; `bun run verify` hijau (test segmen, tautan email/telepon/buat baru,
pembaruan statistik saat completed). Commit: `feat(backend): modul customer dan segmen`.

---

## 2. Tahap 2 — Backend diskon dan promo

### 2.1 Tabel

| Tabel | Kolom |
|---|---|
| `discounts` | `id`, `code` varchar(50), `start_date` timestamptz, `end_date` timestamptz, `usage_limit` integer null, `status` varchar(30), `discount_type` varchar(30), `discount_value` integer, `applies_to_type` varchar(30), `applies_to_id` uuid null, audit. Partial unique `code`, index `(applies_to_type, applies_to_id)` |
| `orders` | Tambah `discount_id` FK null, `discount_code` varchar(50) null (snapshot), `discount_amount` bigint(number) default 0 |

Rumus total order menjadi: `total = subtotal − discount_amount + shipping_amount`. Ubah fungsi domain total
06 + test. Order lama (sebelum migrasi) punya `discount_amount = 0`, jadi tetap konsisten.

Enum shared: `DISCOUNT_TYPES = ["percentage","fixed_amount","free_shipping"]`,
`DISCOUNT_TARGETS = [...]` (8 nilai lama), `DISCOUNT_STATUSES = ["active","inactive"]`.
Registry: `discount: ["create","read","update","delete"]`.

### 2.2 Aturan (salin dari `discount.service.ts` dan `promo.service.ts`)

| Aturan | Error |
|---|---|
| `end_date > start_date` | `BusinessRuleError("end date must be after start date")` |
| percentage 1–100; fixed_amount ≥ 1; free_shipping → value dipaksa 0 | `("percentage value must be between 1 and 100")` / `("fixed amount value must be greater than 0")` |
| Sasaran entitas (`product`, `category`, `collection`, `customer`) wajib `appliesToId` yang ada; sasaran scope melarang `appliesToId` | `BusinessRuleError("applies_to_id is required for this target type")` / `("applies_to_id is not allowed for this target type")` / `NotFoundError("<type> not found")` |
| Validasi promo: kode tidak ada → `("promo code not found")`; inactive → `("promo code is not active")`; scheduled → `("promo code is not yet valid")`; expired → `("promo code has expired")`; limit habis → `("promo code usage limit reached")`; subtotal eligible 0 → `("promo code is not applicable to this order")` | `BusinessRuleError` (400) |
| Nominal: percentage `floor(eligible × value / 100)`; fixed `min(value, eligible)`; free_shipping `freeShipping: true` | - |

Eligible subtotal per sasaran = fungsi `eligibleSubtotal` lama (collection via `collection_items` varian →
produk). Semua harga yang dipakai = `price` varian (harga yang dibayar).

### 2.3 Endpoint

| Method | Path | Permission / aktor | Use case |
|---|---|---|---|
| POST/GET | `/api/admin/discounts` | `discount.create` / `discount.read` | create / list (search, status termasuk scheduled/expired) |
| GET | `/api/admin/discounts/stats` | `discount.read` | Bentuk lama (aktif sekarang, total pemakaian, revenue impact = Σ `discount_amount` order non-cancelled, …) |
| GET/PATCH/DELETE | `/api/admin/discounts/:id` | read / update / delete | detail (dengan `targetName`, `used`) / update merge seperti lama / soft delete |
| POST | `/api/promo/validate` | publik (actor anonymous/user) | `{ code, items: [{ sku, quantity }] }` → bentuk `PromoValidationResult` lama. Tidak membuat customer (hanya cari tautan user) |

### 2.4 Checkout

`POST /api/checkout` menerima `promoCode?`. Dalam UoW checkout: evaluasi promo **setelah** lock varian dan
**sebelum** hitung total; `countActiveUsage` dihitung di dalam transaksi yang sama (kunci baris diskon dengan
`select ... for update` supaya limit tidak terlampaui oleh checkout bersamaan). Free shipping:
`discount_amount = shipping_amount`. Simpan `discount_id`, `discount_code`, `discount_amount`. Item Midtrans
ditambah baris potongan bernilai negatif kalau `discount_amount > 0` (pastikan jumlah item = gross amount;
cek dokumentasi adapter Midtrans yang ada; kalau Midtrans menolak, berhenti dan tanya).
`POST /api/checkout/shipping-cost` tidak berubah.

**Selesai jika:** migrasi `discounts`; `bun run verify` hijau (setiap baris 2.2; checkout dengan percentage,
fixed, free shipping; limit 1 dengan dua checkout bersamaan di integration test → satu gagal). Commit:
`feat(backend): diskon, validasi promo, dan potongan di checkout`.

---

## 3. Tahap 3 — Webadmin Customers

Salin `pages/customers/*` → `presentation/pages/customers/`: `CustomersList`, `CustomerDetail`,
`CustomerFormModal`, `CustomerPickerModal`, `CustomerAvatar`, `SegmentBadge`, `customerFormSchema`,
`format.ts`, `orders.ts`, `pickedCustomer.ts`. `SegmentBadge` lama memakai data dummy → pakai `segment` dari
DTO (K22). Export CSV via `GET /admin/customers/bulk`. Route: `/customers`, `/customers/:id`.

**Selesai jika:** `bun run verify` hijau; parity: list (isi, kosong, filter segmen), detail dengan riwayat
order, modal tambah, modal edit dengan error duplikat; e2e `customers.spec.ts`: tambah, edit, email duplikat
(gagal), export. Commit: `feat(webadmin): halaman customers identik backpanel`.

---

## 4. Tahap 4 — Webadmin Discounts

Salin `pages/discounts/*` (`DiscountsPage`, `DiscountModal`, `discountSchema`, `format.ts`). Pilihan sasaran
entitas memakai endpoint list produk/kategori/collection/customer yang sudah ada. Route `/discounts`.

**Selesai jika:** `bun run verify` hijau; parity: list (aktif, scheduled, expired, inactive tampil dengan
badge berbeda), list kosong, modal create untuk tiap tipe diskon, modal edit; e2e `discounts.spec.ts`: buat
diskon percentage, kode duplikat (gagal), ubah status inactive. Perbarui status 14 di README. Commit:
`feat(webadmin): halaman discounts identik backpanel`.

## 5. Checklist pengujian manual

- [ ] Checkout user login pertama kali membuat customer; checkout kedua memakai customer yang sama.
- [ ] Promo `fixed_amount` lebih besar dari subtotal eligible → potongan = subtotal eligible.
- [ ] Order dibatalkan → `used` diskon berkurang.

## 6. Di Luar Scope (JANGAN dikerjakan)

- Kolom promo di checkout webclient (17).
- Segmen `vip_customer` / `newsletter_subscribers` sebagai sasaran yang benar-benar berlaku.
- Order POS/order sales dengan diskon (15 memakai mesin yang sama).
