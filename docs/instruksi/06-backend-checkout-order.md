# 06 — Backend: Checkout, Pembayaran Midtrans & Order

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau Midtrans/Biteship merespons berbeda dari dokumen ini,
> **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- **05 harus sudah selesai**: varian, stok ledger (`StockRepository`, `VariantRepository.lockForUpdate`),
  dan seed `--sample` sudah ada.
- **04**: `optionalUser` / `requireUser` (actor `user:<id>`), `requirePermission` untuk admin.
- Alur bisnis **diambil dari instruksi lama** *Checkout Storefront + Validasi Kode Promo + Pembayaran
  Midtrans* (`../khena-backend/issue.md`, selesai di PR #105) dan `../khena-backend/docs/07-alur-bisnis.md`
  (bagian Checkout Online, Webhook Midtrans, Ongkos Kirim, Status Order). Kode lama yang sudah teruji
  dan boleh dijadikan **acuan perilaku** (bukan disalin mentah):
  - `../khena-backend/src/services/midtrans.service.ts` (payload Snap, header auth, signature)
  - `../khena-backend/src/services/biteship.service.ts` (payload rates, tarif termurah)
  - `../khena-backend/src/services/public-checkout.service.ts` (urutan checkout & webhook)
- Keputusan owner: K7 (Midtrans + Biteship), K10 (guest checkout, keranjang di frontend).

## 0. Ringkasan

| Lama | Monorepo (MVP) |
|---|---|
| Tabel `sales_orders` untuk semua channel (POS, order sales, online, marketplace) | Tabel `orders` dengan kolom `channel` (MVP hanya `online`; channel lain di 09) |
| Kode promo di checkout | **Belum** (09). `total = subtotal + shippingAmount` |
| Customer dibuat/ditautkan saat checkout | **Belum** (09). Order menyimpan data pembeli + `user_id` (kalau login) |
| Belum ada endpoint publik untuk cek status order | `GET /api/orders/track/:invoice?token=` (guest) dan `GET /api/me/orders` (user) |
| Pemeriksaan stok tanpa lock (bisa minus saat bersamaan) | Varian di-**lock** (`SELECT ... FOR UPDATE`) di dalam transaksi checkout |
| `ConflictError`/`NotFoundError` → 400 | 409 / 404 |

Yang **sama**: nomor invoice `WEB-YYYYMM-NNNN` (reset per bulan, waktu UTC), stok dipotong **saat
checkout**, Snap berlaku 24 jam, HTTP ke luar **di luar** transaksi DB, gagal buat pembayaran → order
`cancelled` + stok kembali + 502, webhook idempoten dengan lock baris order, tarif ongkir termurah dari
`jne,jnt,sicepat`, signature `sha512(order_id + status_code + gross_amount + SERVER_KEY)`.

```mermaid
sequenceDiagram
  participant W as Webclient
  participant S as Backend
  participant B as Biteship
  participant DB as Postgres
  participant M as Midtrans
  W->>S: POST /api/checkout (keranjang dari localStorage)
  S->>DB: validasi SKU + cek stok (tanpa lock)
  S->>B: tarif termurah
  S->>DB: TRANSAKSI: lock varian, cek stok ulang, nomor invoice, order + item, stok −
  S->>M: buat transaksi Snap
  alt sukses
    S->>DB: simpan token & redirect URL
    S-->>W: 201 { invoiceNumber, redirectUrl, trackingToken }
    W->>M: redirect ke halaman bayar
    M->>S: POST /api/payments/midtrans/notification
    S->>DB: TRANSAKSI: lock order, set paid / batal + stok kembali
  else gagal
    S->>DB: TRANSAKSI: order cancelled, stok +
    S-->>W: 502 PAYMENT_ERROR
  end
```

---

## 1. Tahap 1 — DTO, ENV, port & adapter layanan luar

### 1.1 `packages/shared/src/dto/order.ts`

```ts
import type { OrderStatus, PaymentStatus } from "../enums";
import type { AuditDto } from "./access";

export interface CheckoutItemInput {
  sku: string; // SKU VARIAN
  quantity: number;
}

export interface CheckoutRequest {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  province: string;
  postalCode: string;
  deliveryNotes?: string;
  items: CheckoutItemInput[];
}

export interface ShippingQuoteRequest {
  postalCode: string;
  items: CheckoutItemInput[];
}

export interface ShippingQuoteDto {
  shippingCost: number;
  courierCode: string;
  courierService: string;
}

export interface CheckoutResultDto {
  orderId: string;
  invoiceNumber: string;
  subtotal: number;
  shippingAmount: number;
  total: number;
  paymentStatus: PaymentStatus;
  /** Halaman bayar Midtrans Snap. */
  redirectUrl: string;
  /** Hanya dikirim SEKALI. Disimpan webclient untuk melacak order guest. */
  trackingToken: string;
  paymentExpiresAt: string;
}

export interface OrderItemDto {
  id: string;
  sku: string;
  productName: string;
  colorName: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface ShippingAddressDto {
  recipientName: string;
  phone: string;
  address: string;
  city: string;
  province: string;
  postalCode: string;
  notes: string | null;
}

/** Status order untuk publik (guest via token). TANPA alamat & telepon. */
export interface TrackOrderDto {
  invoiceNumber: string;
  orderDate: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  subtotal: number;
  shippingAmount: number;
  total: number;
  trackingNumber: string | null;
  paidAt: string | null;
  /**
   * Link bayar ulang (halaman Snap) selama order masih `pending` + `unpaid` dan
   * `payment_expires_at` belum lewat; selain itu null. Untuk pembeli tamu yang
   * menutup halaman bayar sebelum selesai.
   */
  paymentUrl: string | null;
  items: OrderItemDto[];
}

export interface MyOrderSummaryDto {
  invoiceNumber: string;
  orderDate: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  total: number;
  itemCount: number;
}

export interface MyOrderDetailDto extends TrackOrderDto {
  shipping: ShippingAddressDto;
}

export interface AdminOrderListItemDto {
  id: string;
  invoiceNumber: string;
  orderDate: string;
  channel: "online";
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  buyerName: string;
  buyerEmail: string;
  total: number;
  itemCount: number;
  isGuest: boolean;
}

export interface AdminOrderDetailDto extends AuditDto {
  id: string;
  invoiceNumber: string;
  orderDate: string;
  channel: "online";
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  buyer: { name: string; email: string; phone: string; userId: string | null };
  shipping: ShippingAddressDto;
  courierCode: string | null;
  courierService: string | null;
  trackingNumber: string | null;
  subtotal: number;
  shippingAmount: number;
  total: number;
  paymentType: string | null;
  paymentExpiresAt: string | null;
  paidAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  adminNote: string | null;
  items: OrderItemDto[];
}
```

### 1.2 ENV

```
# --- Pengiriman ---------------------------------------------------------
# biteship | fake. `fake` hanya untuk development/test (ditolak di production).
SHIPPING_PROVIDER=biteship
BITESHIP_API_KEY=
BITESHIP_BASE_URL=https://api.biteship.com
# Kode pos gudang asal. WAJIB dikonfirmasi owner (backend lama memakai placeholder 40111).
SHIPPING_ORIGIN_POSTAL_CODE=

# --- Pembayaran ---------------------------------------------------------
# midtrans | fake. `fake` hanya untuk development/test (ditolak di production).
PAYMENT_PROVIDER=midtrans
MIDTRANS_SERVER_KEY=
MIDTRANS_IS_PRODUCTION=false
# Halaman webclient setelah bayar (callbacks.finish Snap).
MIDTRANS_FINISH_REDIRECT_URL=http://localhost:3000/checkout/selesai
```

`.env.test`: `SHIPPING_PROVIDER=fake`, `PAYMENT_PROVIDER=fake`, `MIDTRANS_SERVER_KEY=test-server-key`, `MIDTRANS_FINISH_REDIRECT_URL=http://localhost:3100/checkout/selesai`,
`SHIPPING_ORIGIN_POSTAL_CODE=40111`. `loadConfig()`:

- Melempar kalau `nodeEnv === "production"` dan salah satu provider `fake`.
- Melempar kalau provider `biteship` tapi `BITESHIP_API_KEY` kosong, atau `midtrans` tapi `MIDTRANS_SERVER_KEY` kosong.
- `SHIPPING_ORIGIN_POSTAL_CODE` wajib 5 digit.
- `MIDTRANS_SERVER_KEY` **selalu** wajib (dipakai verifikasi signature webhook, termasuk oleh provider fake).

### 1.3 Port

```ts
// application/ports/shipping-rate-provider.port.ts
export interface ShippingRateRequest {
  destinationPostalCode: string;
  items: { sku: string; unitPrice: number; weightGrams: number; quantity: number }[];
}
export interface ShippingRate {
  price: number;
  courierCode: string;
  courierService: string;
}
export interface ShippingRateProvider {
  /** Tarif TERMURAH. Gagal / tidak ada tarif → ShippingProviderError. */
  cheapestRate(request: ShippingRateRequest): Promise<ShippingRate>;
}

// application/ports/payment-gateway.port.ts
export interface CreatePaymentRequest {
  invoiceNumber: string; // order_id di Midtrans
  grossAmount: number;
  items: { id: string; name: string; price: number; quantity: number }[]; // jumlah price×qty = grossAmount
  customer: { name: string; email: string; phone: string };
  shippingAddress: { name: string; phone: string; address: string; city: string; postalCode: string };
  expiryHours: number;
}
export interface CreatedPayment {
  token: string;
  redirectUrl: string;
}
export interface PaymentNotificationSignature {
  orderId: string;
  statusCode: string;
  grossAmount: string; // string mentah, mis. "4515000.00"
  signatureKey: string;
}
export interface PaymentGateway {
  createPayment(request: CreatePaymentRequest): Promise<CreatedPayment>; // gagal → PaymentProviderError
  verifySignature(input: PaymentNotificationSignature): boolean;
}

// application/ports/secure-token.port.ts
/** Token acak untuk pelacakan order guest. Hanya hash yang disimpan di DB. */
export interface SecureTokens {
  generate(): string; // 32 byte acak, base64url
  hash(token: string): string; // sha256 hex
  equals(a: string, b: string): boolean; // timing-safe
}
```

### 1.4 Adapter

| File | Isi |
|---|---|
| `infrastructure/shipping/biteship-shipping-rate-provider.ts` | Tiru `biteship.service.ts` lama: `POST {BITESHIP_BASE_URL}/v1/rates/couriers`, header `Authorization: <API_KEY>` (tanpa "Bearer"), body `{ origin_postal_code: number, destination_postal_code: number, couriers: "jne,jnt,sicepat", items: [{ name: sku, value: unitPrice, weight: weightGrams, quantity }] }`, timeout 10 detik. Pilih `pricing[]` dengan `price` terkecil → `{ price, courierCode: courier_code, courierService: courier_service_code }`. Kegagalan dicatat `logger.error` (status + body response, **tanpa** API key) lalu `ShippingProviderError` |
| `infrastructure/shipping/fake-shipping-rate-provider.ts` | Deterministik: `price = 15000 + ceil(totalWeightGrams / 1000) * 2000`, `courierCode: "fake"`, `courierService: "reg"`. Kode pos `"99999"` → `ShippingProviderError("no shipping rate available for this destination")` (untuk test jalur gagal) |
| `infrastructure/payment/midtrans-signature.ts` | `verifyMidtransSignature(input, serverKey)`: `sha512(orderId + statusCode + grossAmount + serverKey)` hex, dibandingkan **timing-safe** |
| `infrastructure/payment/midtrans-payment-gateway.ts` | Tiru `midtrans.service.ts` lama: `POST {base}/snap/v1/transactions` (`base` sandbox `https://app.sandbox.midtrans.com`, production `https://app.midtrans.com`), header `Authorization: Basic base64(serverKey + ":")`, body `transaction_details`, `item_details` (nama dipotong **50** karakter), `customer_details` (+ `shipping_address`, `country_code: "IDN"`), `expiry: { unit: "hours", duration }`, `callbacks.finish` = `MIDTRANS_FINISH_REDIRECT_URL`. Timeout 10 detik. Respons tanpa `token`/`redirect_url` → `PaymentProviderError` |
| `infrastructure/payment/fake-payment-gateway.ts` | `token = "fake-" + invoiceNumber`, `redirectUrl = MIDTRANS_FINISH_REDIRECT_URL + "?order_id=" + invoiceNumber + "&fake=1"`. `grossAmount === 13131313` → `PaymentProviderError` (untuk test jalur gagal). `verifySignature` memakai `verifyMidtransSignature` yang sama |
| `infrastructure/security/crypto-secure-tokens.ts` | `node:crypto` `randomBytes(32).toString("base64url")`, `createHash("sha256")`, `timingSafeEqual` |

Container memilih adapter berdasarkan `config.shipping.provider` / `config.payment.provider`.

**Selesai jika:** typecheck bersih; test unit `verifyMidtransSignature` (contoh signature valid dihitung di
test; signature salah → false) dan fake provider. Commit: `feat(backend): port dan adapter midtrans serta biteship`.

---

## 2. Tahap 2 — Schema & domain order

### 2.1 Tabel

| Tabel | Kolom | Index/aturan |
|---|---|---|
| `orders` | `id` uuid, `invoice_number` varchar(30), `channel` varchar(30) default `'online'`, `order_date` timestamptz, `status` varchar(30), `payment_status` varchar(30), `user_id` text null FK `auth_users.id` `onDelete: "set null"`, `buyer_name` varchar(255), `buyer_email` varchar(320), `buyer_phone` varchar(20), `shipping_address` text, `shipping_city` varchar(100), `shipping_province` varchar(100), `shipping_postal_code` varchar(5), `delivery_notes` varchar(500) null, `courier_code` varchar(30) null, `courier_service` varchar(50) null, `tracking_number` varchar(100) null, `subtotal` / `shipping_amount` / `total` bigint(number), `payment_provider` varchar(30), `payment_token` text null, `payment_url` text null, `payment_type` varchar(50) null, `payment_expires_at` timestamptz null, `paid_at` timestamptz null, `cancelled_at` timestamptz null, `cancel_reason` varchar(200) null, `admin_note` varchar(1000) null, `tracking_token_hash` varchar(64), audit | partial unique `invoice_number`; index `user_id`, `status`, `payment_status`, `order_date` |
| `order_items` | `id`, `order_id` FK, `variant_id` FK, `sku` varchar(64), `product_name` varchar(200), `color_name` varchar(60) null, `unit_price` bigint, `quantity` integer, `line_total` bigint, audit | index `order_id`, `variant_id` |
| `invoice_sequences` | `id`, `prefix` varchar(10), `period` varchar(6) (`YYYYMM`), `last_number` integer, audit | partial unique `(prefix, period)` |

`order_items` menyimpan **snapshot** nama produk, warna, dan harga saat checkout: perubahan katalog
setelahnya tidak mengubah order.

### 2.2 Domain `src/domain/order/` (fungsi murni + test lengkap)

`order.ts`:

```ts
/** Transisi status yang diizinkan (07-alur-bisnis lama, bagian Status Order). */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export function assertCanTransition(order: { status: OrderStatus; paymentStatus: PaymentStatus }, to: OrderStatus, input: { trackingNumber?: string | null }): void
```

| Aturan `assertCanTransition` | Error (`BusinessRuleError`) |
|---|---|
| `to` tidak ada di `ORDER_TRANSITIONS[from]` | `cannot change status from <from> to <to>` |
| Order belum `paid` hanya boleh ke `cancelled` | `unpaid order can only be cancelled` |
| Ke `shipped` wajib `trackingNumber` tidak kosong | `tracking number is required` |

Fungsi lain:

| Fungsi | Isi |
|---|---|
| `calculateTotals(lines: { unitPrice; quantity }[], shipping)` | `{ subtotal, total }`, semua integer |
| `buildInvoiceNumber(prefix, date, n)` | `WEB-202612-0001` (UTC, nomor minimal 4 digit) |
| `invoicePeriod(date)` | `"202612"` (UTC) |
| `assertCheckoutItems(items)` | 1–20 baris, `quantity` integer 1–99, SKU tidak dobel → `BusinessRuleError("invalid quantity" / "too many items" / "duplicate item: <sku>")` |
| `normalizePostalCode(code)` | 5 digit, selain itu `BusinessRuleError("invalid postal code")` |
| `mapMidtransStatus(transactionStatus, fraudStatus)` | `"paid"` (settlement, atau capture + accept), `"failed"` (deny, cancel), `"expired"` (expire), `"ignore"` (lainnya) |

### 2.3 Repository (interface di `domain/order/`)

- `OrderRepository`: `create(order, items, actor)`, `findById`, `findByInvoice`, **`findByInvoiceForUpdate`**
  (`for update`), `listForAdmin(query)`, `listByUser(userId, PageQuery)`, `update(id, patch, actor)`.
- `InvoiceSequenceRepository`: `next(prefix, period, actor)`: `insert ... on conflict (prefix, period)
  where deleted_at is null do update set last_number = invoice_sequences.last_number + 1, updated_at, updated_by
  returning last_number`. Atomik, aman dipanggil bersamaan.

Tambahkan ke `Repositories` dan `createRepositories()`.

**Selesai jika:** migrasi `orders` dibuat & dijalankan; test domain lengkap; `bun run verify` hijau.
Commit: `feat(backend): schema dan aturan domain order`.

---

## 3. Tahap 3 — Use case checkout & webhook

### 3.1 `order.shipping.quote` — `CalculateShippingUseCase`

Input `ShippingQuoteRequest`. `normalizePostalCode`, `assertCheckoutItems`, ambil varian dari SKU (harus
**dapat dibeli**: varian aktif `visible`, produk aktif `published`, kategori tidak terhapus; kalau tidak →
`BusinessRuleError("product not available: <sku>")`), lalu `ShippingRateProvider.cheapestRate`.
Stok **tidak** diperiksa (sama dengan lama). Output `ShippingQuoteDto`.

Buat helper bersama `application/order/load-purchasable-lines.ts` yang dipakai quote dan checkout:
SKU → `{ variantId, sku, productName, colorName, unitPrice, weightGrams, quantity }`.

### 3.2 `order.checkout.create` — `CheckoutUseCase`

Input: `CheckoutRequest` + `{ userId: string | null }`. Actor dari presentation: `user:<id>` kalau login,
selain itu `guest:<email>`.

| # | Langkah | Gagal → |
|---|---|---|
| 1 | Validasi bentuk tambahan: `normalizePostalCode`, `assertCheckoutItems`, email lowercase | 400 |
| 2 | `loadPurchasableLines` | 400 `product not available` |
| 3 | Cek stok **tanpa lock** (`StockRepository.balances`) supaya gagal cepat | 400 `insufficient stock for <sku>` |
| 4 | `ShippingRateProvider.cheapestRate` (di luar transaksi) | 502 `SHIPPING_ERROR` |
| 5 | `uow.run`: `variants.lockForUpdate(ids)` → `stock.balances` ulang → cek stok → `invoiceSequences.next("WEB", period)` → `orders.create` (status `pending`, payment `unpaid`, `payment_provider`, `payment_expires_at = now + 24 jam`, `tracking_token_hash`) → `stock.append` (`reason: "order"`, `quantity: -qty`, `referenceId: order.id`) | 400 `insufficient stock` (rollback) |
| 6 | `PaymentGateway.createPayment` (di luar transaksi). `items` = setiap baris (`id: sku`, `name: "<produk> - <warna>"`) + baris ongkir `{ id: "SHIPPING", name: "Ongkos kirim", price: shippingAmount, quantity: 1 }` | lanjut ke 7 |
| 7a | Sukses: `orders.update` simpan `payment_token`, `payment_url` | - |
| 7b | Gagal: `uow.run`: order → `cancelled`, `payment_status: "failed"`, `cancelled_at`, `cancel_reason: "payment creation failed"` + `stock.append` (`reason: "order_cancel"`, quantity positif). Lalu lempar `PaymentProviderError` | 502 `PAYMENT_ERROR` |
| 8 | Output `CheckoutResultDto` dengan `trackingToken` **plaintext** (satu-satunya saat token terlihat) | - |

Test wajib (dengan fake): sukses (stok berkurang, order pending/unpaid, actor guest/user benar, total
benar, item Midtrans termasuk ongkir dan jumlahnya = total); SKU tidak tersedia; stok kurang di langkah 3;
stok kurang di langkah 5 (fake balances berubah di antara 3 dan 5); ongkir gagal (tidak ada order dibuat);
pembayaran gagal (order cancelled + stok kembali + 502); nomor invoice berurutan.

### 3.3 `order.payment.handle_notification` — `HandlePaymentNotificationUseCase`

Input: body notifikasi Midtrans (`order_id`, `status_code`, `gross_amount`, `signature_key`,
`transaction_status`, `fraud_status?`, `payment_type?`). Actor: `{ kind: "webhook", provider: "midtrans" }`.

| # | Langkah |
|---|---|
| 1 | `verifySignature` gagal → `ForbiddenError("invalid signature")` (403) |
| 2 | `mapMidtransStatus` → `"ignore"` → selesai, return `{ handled: false }` |
| 3 | `uow.run`: `findByInvoiceForUpdate(order_id)`; tidak ada → `NotFoundError("order not found")` |
| 4 | `Number(gross_amount) !== order.total` → log `error` "midtrans amount mismatch" dan lempar `BusinessRuleError("amount mismatch")` |
| 5 | `paid`: sudah `paid` → no-op. Order `cancelled` → **jangan** diubah, log `error` "payment received for cancelled order, manual refund required" (sama dengan lama). Selain itu → `payment_status: "paid"`, `paid_at`, `payment_type` |
| 6 | `failed` / `expired`: kalau `payment_status` sudah bukan `unpaid` → no-op. Selain itu → `payment_status` sesuai, `status: "cancelled"`, `cancelled_at`, `cancel_reason: "payment <failed/expired>"` + stok kembali (`order_cancel`) |
| 7 | Return `{ handled: true }` |

Logger diteruskan ke use case lewat port `AppLogger` (sudah ada di 03) untuk log error langkah 4–5.

Test wajib: signature salah; status diabaikan; notifikasi `settlement` dua kali (idempoten); `expire`
mengembalikan stok sekali saja walau dikirim dua kali; pelunasan untuk order cancelled; amount mismatch.

### 3.4 Use case baca

| `name` | Input | Aturan |
|---|---|---|
| `order.public.track` | `{ invoiceNumber, token }` | Order tidak ada **atau** `hash(token)` tidak cocok → `NotFoundError("order not found")` (pesan sama supaya invoice tidak bisa ditebak) |
| `order.my.list` | `{ userId, page, limit }` | Order milik user, terbaru dulu |
| `order.my.get` | `{ userId, invoiceNumber }` | Bukan milik user → 404. Aturan `paymentUrl` sama dengan `order.public.track` |

### 3.5 Use case admin

| `name` | Input | Aturan |
|---|---|---|
| `order.admin.list` | `{ status?, paymentStatus?, search?, dateFrom?, dateTo?, page, limit }` | `search` di invoice, nama, email pembeli. Rentang tanggal inklusif (UTC). Terbaru dulu |
| `order.admin.get` | `{ id }` | 404 |
| `order.admin.update_status` | `{ id, status, trackingNumber?, adminNote? }` | `uow.run` + `findByInvoiceForUpdate`/lock by id; `assertCanTransition`; `shipped` menyimpan `tracking_number`; `cancelled` → `cancelled_at`, `cancel_reason: "cancelled by admin"`, stok kembali. Membatalkan order `paid` **diizinkan**, tapi log `warn` "paid order cancelled, manual refund required" (refund di luar sistem, sama dengan lama). Membatalkan dari dashboard **tidak** membatalkan transaksi di Midtrans |

**Selesai jika:** `bun run verify` hijau dengan semua test di atas. Commit: `feat(backend): use case checkout, webhook, dan order`.

---

## 4. Tahap 4 — Endpoint

### 4.1 Publik

| Method | Path | Guard | Catatan |
|---|---|---|---|
| POST | `/api/checkout/shipping-cost` | - | `parse: "json"`, rate limit 30/menit/IP |
| POST | `/api/checkout` | `optionalUser` | `parse: "json"`, rate limit 10/menit/IP. Actor: user atau `guest:<email>` (set via `setRequestActor` **sebelum** `runAction`). `201` |
| GET | `/api/orders/track/:invoiceNumber` | - | Query `token` (wajib, maks 100). Rate limit 30/menit/IP |
| GET | `/api/me/orders` | `requireUser` | pagination |
| GET | `/api/me/orders/:invoiceNumber` | `requireUser` | |
| POST | `/api/payments/midtrans/notification` | - (signature) | `parse: "json"`. Body **longgar** (`t.Object({...}, { additionalProperties: true })`) karena Midtrans mengirim banyak field. Selalu `200 { data: { handled } }` kalau signature valid, **termasuk** status yang diabaikan. Tanpa CORS khusus (server-to-server) |

Skema `POST /api/checkout`:

| Field | Aturan |
|---|---|
| `name` | 2–255 |
| `email` | `format: "email"`, maks 320 |
| `phone` | maks 20, pola `^\+?[0-9\s-]{8,20}$` |
| `address` | 5–500 |
| `city`, `province` | 2–100 |
| `postalCode` | `^[0-9]{5}$` |
| `deliveryNotes` | opsional, maks 500 |
| `items` | 1–20 item `{ sku: string ≤64, quantity: integer 1–99 }` |

### 4.2 Admin

| Method | Path | Permission |
|---|---|---|
| GET | `/api/admin/orders` | `order.read` |
| GET | `/api/admin/orders/:id` | `order.read` |
| PATCH | `/api/admin/orders/:id/status` | `order.update` |

### 4.3 Test presentation

`app.handle`: checkout guest → 201 + actor `guest:<email>` di log action; checkout dengan sesi user palsu →
actor `user:<id>`; webhook signature salah → 403 envelope; track token salah → 404; `/api/me/orders` tanpa
sesi → 401; admin update status tanpa CSRF → 403.

**Selesai jika:** `bun run verify` hijau. Commit: `feat(backend): endpoint checkout, webhook, dan order`.

---

## 5. Tahap 5 — Integration test & uji manual

### 5.1 Integration test (`khena_test`)

| File | Kasus |
|---|---|
| `drizzle-invoice-sequence.repository.int.test.ts` | 20 pemanggilan `next()` **paralel** (`Promise.all`) menghasilkan nomor 1–20 tanpa duplikat; periode berbeda mulai dari 1 |
| `checkout.int.test.ts` | Use case checkout dengan repository Drizzle sungguhan + fake provider: dua checkout **paralel** untuk varian stok 1 → tepat satu sukses, satu `insufficient stock`, stok akhir 0 |

### 5.2 Uji manual (provider fake, seed `--sample`)

```bash
BASE=http://localhost:5000/api
curl -s -X POST $BASE/checkout/shipping-cost -H "Content-Type: application/json" \
  -d '{"postalCode":"40115","items":[{"sku":"KURSI-001-BLK","quantity":2}]}'
curl -s -X POST $BASE/checkout -H "Content-Type: application/json" -H "Origin: http://localhost:3000" \
  -d '{"name":"Budi","email":"Budi@Example.com","phone":"081234567890","address":"Jl. Mawar 1","city":"Bandung","province":"Jawa Barat","postalCode":"40115","items":[{"sku":"KURSI-001-BLK","quantity":2}]}'
```

Simulasikan webhook (signature dihitung dengan server key test):

```bash
INV=WEB-YYYYMM-0001; AMT=<total>.00
SIG=$(bun -e "console.log(new Bun.CryptoHasher('sha512').update('${INV}200${AMT}test-server-key').digest('hex'))")
curl -s -X POST $BASE/payments/midtrans/notification -H "Content-Type: application/json" \
  -d "{\"order_id\":\"$INV\",\"status_code\":\"200\",\"gross_amount\":\"$AMT\",\"signature_key\":\"$SIG\",\"transaction_status\":\"settlement\",\"payment_type\":\"bank_transfer\"}"
```

Checklist:

- [ ] Quote mengembalikan tarif fake; kode pos `99999` → 502 `SHIPPING_ERROR`
- [ ] Checkout → 201; stok `KURSI-001-BLK` berkurang 2; `orders.created_by` = `guest:budi@example.com`
- [ ] Checkout jumlah melebihi stok → 400 `insufficient stock for KURSI-001-BLK`
- [ ] Checkout `SOFA-001-WHT` (stok 0) → 400; `KURSI-001-OAK` (hidden) → 400 `product not available`
- [ ] Webhook `settlement` → order `paid`, `updated_by` = `midtrans`; dikirim ulang → tetap `paid`, tidak ada perubahan lain
- [ ] Order lain + webhook `expire` → `cancelled`, stok kembali; dikirim ulang → stok tidak bertambah lagi
- [ ] Webhook signature salah → 403
- [ ] `GET /orders/track/<inv>?token=<trackingToken>` → status; token salah → 404
- [ ] Login user (cookie dari 04 §9) lalu checkout → `user_id` terisi; `GET /me/orders` menampilkannya
- [ ] Admin: list/filter order, `PATCH status` pending→processing pada order unpaid → 400 `unpaid order can only be cancelled`; order paid → processing → shipped tanpa resi → 400; dengan resi → OK; cancel order lain → stok kembali
- [ ] File log berisi action `order.checkout.create` (success/failure), `order.payment.handle_notification`, dan **tidak** berisi snap token, tracking token, nomor telepon, atau alamat

### 5.3 Uji sandbox Midtrans & Biteship (opsional, butuh kredensial dari owner)

Kalau owner memberi `MIDTRANS_SERVER_KEY` sandbox dan `BITESHIP_API_KEY`, set provider `midtrans`/`biteship`
di `.env` lokal (bukan `.env.test`), lakukan satu checkout, buka `redirectUrl`, bayar dengan simulator
sandbox, dan pastikan webhook diterima (butuh URL publik, mis. tunnel. **Tanya owner** sebelum memasang
tunnel). Kalau kredensial belum ada, lewati dan catat di laporan.

**Selesai jika:** integration test dan checklist 5.2 hijau, `bun run verify` hijau. Perbarui
`apps/backend/README.md` (alur checkout, webhook, status order, ENV provider) dan status 06 di
`docs/instruksi/README.md`. Commit: `test(backend): integration test checkout dan sekuens invoice`.

---

## 6. Di Luar Scope (JANGAN dikerjakan)

- Kode promo / diskon, customer & segmen, POS, order sales manual, marketplace, purchase order,
  dashboard statistik, delivery schedule → instruksi 09.
- Refund otomatis, pembatalan transaksi di Midtrans dari dashboard, partial shipment.
- Pilihan kurir oleh pembeli (tetap tarif termurah).
- Email notifikasi order.
- Menyimpan keranjang di backend.
