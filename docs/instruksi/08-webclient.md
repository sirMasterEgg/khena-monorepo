# 08 — Webclient (Next.js Storefront)

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau API backend berbeda dari dokumen ini, **berhenti dan
> tanyakan**.
>
> ⚠️ **Next.js versi ini berbeda dari yang mungkin kamu kenal.** Sebelum menulis kode routing, data
> fetching, metadata, gambar, atau config, **baca panduan terkait di `apps/webclient/node_modules/next/dist/docs/`**
> (lihat `apps/webclient/AGENTS.md`). Kalau contoh di dokumen ini bertentangan dengan panduan Next, ikuti
> panduan Next untuk **API**-nya, tetapi tetap pertahankan **perilaku** yang diminta dokumen ini.

## Hubungan dengan Instruksi Sebelumnya

- **06 harus sudah selesai.** 07 boleh sudah atau belum selesai (tidak saling bergantung), tetapi
  **pola frontend** di 07 §1–§3 (AppError, http client, ActionLogger, MutationCache/QueryCache, pola modul)
  dipakai ulang di sini. Kalau 07 belum dikerjakan, baca 07 §1–§3 dulu.
- Endpoint yang dipakai: katalog publik (05 §2.5, §6), checkout/order (06 §4.1), auth user (04 §0, cookie
  `khena.session_token`), log (03 §5.2).
- Referensi tampilan/alur lama: `../khena-website/app/` (shop, product, checkout, account). Ambil **alur**,
  bukan kodenya. Data dummy (`infrastructure/mock`) di project lama **tidak** dibawa: semua data dari backend.
- Keputusan owner: K10 (guest checkout, keranjang di `localStorage`), K7 (Midtrans redirect), K6 (log), K16, K17.

## 0. Ringkasan

| Route | Halaman | Render | Data |
|---|---|---|---|
| `/` | Beranda: hero statis, kategori, produk terbaru (8) | Server | `GET /api/categories`, `GET /api/products?sort=newest&limit=8` |
| `/produk` | Katalog: filter kategori, cari, urut, pagination | Server (+ client untuk kontrol filter) | `GET /api/products` |
| `/produk/[slug]` | Detail: galeri, pilih varian, harga, stok, jumlah, tambah ke keranjang | Server + client island | `GET /api/products/:slug` |
| `/keranjang` | Keranjang | Client | `localStorage` + refresh harga `GET /api/products/:slug` |
| `/checkout` | Form pengiriman, ongkir, ringkasan, bayar | Client | `POST /api/checkout/shipping-cost`, `POST /api/checkout` |
| `/checkout/selesai` | Hasil setelah Midtrans (`?order_id=`) | Client | `GET /api/orders/track/:inv?token=` atau `/api/me/orders/:inv` |
| `/pesanan` | Daftar pesanan: milik akun (kalau login) + "pesanan di perangkat ini" (tamu) | Client | `GET /api/me/orders` + `localStorage` |
| `/pesanan/[invoice]` | Detail pesanan + tombol "Bayar sekarang" kalau `paymentUrl` | Client | track / me |
| `/masuk`, `/daftar` | Auth | Client | better-auth `/api/auth/*` |
| `/akun` | Profil (nama, telepon), ganti password, keluar | Client | better-auth |

Prinsip render:

- **Data publik** (katalog) diambil di **server component** (SEO, tanpa loading spinner).
- **Data milik user** (sesi, pesanan, keranjang) diambil di **client component** dengan
  `credentials: "include"`. Cookie sesi milik domain API, jadi server Next **tidak** bisa membacanya.
- Semua mutation lewat TanStack Query (log otomatis lewat `MutationCache`, 07 §2.1).

Struktur:

```
apps/webclient/src/
├── app/                           route Next (presentation). Tipis: panggil komponen dari presentation/
├── domain/
│   ├── cart/cart.ts               aturan keranjang (murni)
│   └── order/order-status.ts      label & aturan tampilan status
├── application/
│   ├── shared/app-error.ts        sama dengan 07 §1.1
│   ├── ports/                     CatalogRepository, OrderRepository, CartStorage, OrderBookmarkStorage,
│   │                              UserAuthGateway, ActionLogger
│   └── <modul>/*.ts               use case
├── infrastructure/
│   ├── config/env.ts
│   ├── http/{api-client.ts, api-error.ts}
│   ├── repositories/http-*.repository.ts
│   ├── storage/{local-storage-cart.ts, local-storage-order-bookmarks.ts}
│   ├── auth/better-auth-user-gateway.ts
│   └── logging/http-action-logger.ts
├── presentation/
│   ├── components/  hooks/  providers/  lib/{format.ts, error-message.ts}
│   └── views/                     isi halaman (ProductDetailView, CheckoutView, ...)
├── container.server.ts            adapter untuk server component (katalog saja)
└── container.client.ts            adapter untuk browser (semua, termasuk localStorage & logger)
```

`container.client.ts` aman diimpor saat server-render (tidak mengakses `window` saat import; akses `window`
hanya di dalam method). `container.server.ts` **tidak boleh** diimpor dari client component.

---

## 1. Tahap 1 — Infrastruktur, provider, layout

### 1.1 Config

`.env.example` (tambahan dari 02):

```
# Base URL publik file gambar (sama dengan MEDIA_PUBLIC_BASE_URL backend).
NEXT_PUBLIC_MEDIA_BASE_URL=http://localhost:9010/khena-media
```

`next.config.ts`: `transpilePackages: ["@khena/shared"]` dan `images.remotePatterns` dari
`new URL(process.env.NEXT_PUBLIC_MEDIA_BASE_URL)` (protocol, hostname, port, pathname `<path>/**`).
`next.config.ts` adalah **satu-satunya** pengecualian aturan "ENV hanya dibaca di `infrastructure/config`".

### 1.2 HTTP & error

Sama dengan 07 §1.1–§1.2, dengan perbedaan:

- Tidak ada CSRF: auth user tidak memakai CSRF (lihat README, tabel perubahan aturan dibanding 01).
- `withCredentials: true` hanya untuk instance **browser**. Instance **server** (`container.server.ts`)
  tanpa cookie.
- Tidak ada redirect otomatis saat 401 (halaman publik tetap bisa dibuka tanpa login).

### 1.3 Auth user

`infrastructure/auth/better-auth-user-gateway.ts`:

```ts
const authClient = createAuthClient({
  baseURL: env.apiBaseUrl,
  basePath: "/api/auth",
  fetchOptions: { credentials: "include" },
  // Supaya field tambahan `phone` dikenali tipe signUp/updateUser.
  plugins: [inferAdditionalFields({ user: { phone: { type: "string", required: true } } })],
});
```

(`createAuthClient` dari `better-auth/react`, `inferAdditionalFields` dari `better-auth/client/plugins`;
cek nama export di `node_modules/better-auth` versi terpasang.)

Port `UserAuthGateway`: `signUp({ name, email, phone, password })`, `signIn(email, password)`, `signOut()`,
`updateProfile({ name?, phone? })`, `changePassword({ currentPassword, newPassword, revokeOtherSessions })`.
Error better-auth dipetakan ke `AppError` (pesan dari backend dipertahankan, mis. `phone already exists`).

Hook sesi di presentation: `useUserSession()` memakai `authClient.useSession()` dan mengembalikan
`{ user: { id, name, email, phone } | null, isPending }`. Ini satu-satunya tempat presentation menyentuh
better-auth client, dan aksesnya lewat `container.client.ts`.

### 1.4 Logger

Sama dengan 07 §1.4, dengan `source: "webclient"`. Page view: komponen client `<PageView route="/produk/[slug]" />`
yang dipasang di **setiap** `page.tsx` (pola route ditulis eksplisit, bukan path berisi slug). `app/error.tsx`
dan `app/global-error.tsx` mencatat `app.error`.

### 1.5 Provider & layout

- `app/layout.tsx`: `<html lang="id">`, font (`next/font`), metadata dasar (`title.template: "%s | Khena"`),
  `<Providers>` (client): `QueryClientProvider` (pola 07 §2.1; logger-nya memakai `source: "webclient"`), dan listener
  `window` error.
- Header: logo, menu (Beranda, Produk), ikon keranjang dengan **jumlah item** (dari `useCart`), menu akun
  (Masuk/Daftar atau nama user → Pesanan, Akun, Keluar). Ikon dari `react-icons`.
- Footer sederhana.
- Tailwind v4 (`globals.css` dengan `@import "tailwindcss";` + token warna di `@theme`). Desain bersih,
  responsif mobile-first. Semua teks bahasa Indonesia.

**Selesai jika:** `bun run --cwd apps/webclient dev` menampilkan layout; log `page.view` dari webclient
tercatat di backend dengan `source: "webclient"`. Commit: `feat(webclient): fondasi http, auth, log, dan layout`.

---

## 2. Tahap 2 — Katalog

### 2.1 Port & adapter

`CatalogRepository`: `listCategories(PageQuery)`, `listProducts(query: { search?, category?, sort?, page, limit })`,
`getProduct(slug)` (404 → `null`). Mengembalikan DTO `@khena/shared` (`PublicCategoryDto`,
`PublicProductSummaryDto`, `PublicProductDetailDto`, `ListEnvelope`).

### 2.2 Halaman

- **Beranda** (`app/page.tsx`): hero (teks + CTA "Lihat Produk"), grid kategori (link ke `/produk?kategori=<slug>`),
  grid 8 produk terbaru.
- **`/produk`**: searchParams `q`, `kategori`, `urut` (`terbaru` | `harga-terendah` | `harga-tertinggi` | `nama`),
  `hal`. Dipetakan ke query backend (`search`, `category`, `sort`, `page`, `limit=12`). Kontrol filter di
  client component yang mengubah URL (`router.push`, tanpa reload penuh). Tampilkan jumlah hasil, kartu produk,
  pagination, keadaan kosong ("Produk tidak ditemukan").
- **Kartu produk**: gambar (`next/image`, placeholder kalau null), nama, kategori, harga (`formatRupiah`),
  harga coret kalau ada (+ persentase hemat dihitung di `domain`), badge "Stok habis" kalau `!inStock`.
- **`/produk/[slug]`**: `getProduct` di server; `null` → `notFound()`. `generateMetadata` (judul = nama
  produk, deskripsi dipotong 160). Client island `<ProductPurchasePanel>`:
  - Pilih varian (tombol warna; varian tanpa warna ditampilkan dengan SKU).
  - Galeri: gambar varian terpilih, kalau kosong gambar produk.
  - Harga & harga coret varian terpilih; stok: `> 5` "Tersedia", `1–5` "Sisa N", `0` "Stok habis".
  - Jumlah (1 … `min(stok, 99)`), tombol "Tambah ke keranjang" (nonaktif kalau stok 0) → notifikasi kecil
    "Ditambahkan ke keranjang" + log `ui.add_to_cart.click` (`{ sku, quantity }`).
  - Info: deskripsi, material, dimensi (cm) & berat (kg, 1 desimal).

**Selesai jika:** dengan data seed: beranda menampilkan Sofa Alpha, Meja Beta, Kursi Gamma (bukan Lemari
Delta yang `draft`); filter Sofa hanya menampilkan Sofa Alpha; detail Sofa Alpha menampilkan 2 varian dan
varian Putih "Stok habis"; detail Kursi Gamma tidak menampilkan varian Oak (hidden); `/produk/tidak-ada` → 404.
Commit: `feat(webclient): katalog dan detail produk`.

---

## 3. Tahap 3 — Keranjang

### 3.1 Domain `domain/cart/cart.ts` (murni)

```ts
export interface CartLine {
  sku: string; // SKU varian
  slug: string; // untuk refresh data produk
  productName: string;
  variantLabel: string | null; // nama warna
  unitPrice: number; // snapshot saat ditambahkan; diperbarui saat refresh
  imageUrl: string | null;
  quantity: number;
}
export interface Cart {
  lines: CartLine[];
  updatedAt: string;
}

export const CART_LIMITS = { maxLines: 20, maxQuantity: 99 } as const;
```

| Fungsi | Aturan |
|---|---|
| `addLine(cart, line, now)` | SKU sudah ada → jumlah ditambah (maks 99). Baris ke-21 → `CartLimitError` |
| `setQuantity(cart, sku, qty, now)` | `qty <= 0` → hapus baris; maks 99 |
| `removeLine(cart, sku, now)` | - |
| `subtotal(cart)` / `itemCount(cart)` | integer |
| `toCheckoutItems(cart)` | `{ sku, quantity }[]` |
| `applyRefresh(cart, products)` | Perbarui `unitPrice`/`productName`/`imageUrl` dari data terbaru; tandai baris yang varian-nya tidak ada lagi / stok 0 / stok < qty (kembalikan daftar masalah, jangan menghapus diam-diam) |

`CartLimitError` adalah error domain sederhana (`class extends Error`), **bukan** AppError.

### 3.2 Storage

Port `CartStorage { load(): Cart; save(cart: Cart): void; subscribe(listener: () => void): () => void }`.
Adapter `LocalStorageCartStorage`: key `khena.cart.v1`, JSON; data rusak → keranjang kosong; snapshot
di-cache (objek yang sama sampai ada perubahan, syarat `useSyncExternalStore`); dengarkan event `storage`
supaya tab lain ikut berubah.

Hook `useCart()` di presentation: `useSyncExternalStore(subscribe, load, () => EMPTY_CART)` + aksi
(`add`, `setQuantity`, `remove`, `clear`) yang memanggil fungsi domain lalu `save`.

### 3.3 Halaman `/keranjang`

- Daftar baris: gambar, nama + varian, harga satuan, input jumlah (− / +), subtotal baris, hapus.
- Saat dibuka: refresh data produk per `slug` unik (`useQueries` → `getProduct`) lalu `applyRefresh`.
  Tampilkan peringatan per baris ("Harga berubah", "Stok tersisa N", "Produk tidak tersedia").
- Ringkasan: subtotal, catatan "Ongkos kirim dihitung di checkout", tombol "Lanjut ke checkout" (nonaktif
  kalau keranjang kosong atau ada baris bermasalah).
- Keranjang kosong → ajakan ke `/produk`.

**Selesai jika:** tambah 2 produk, ubah jumlah, hapus, reload → keranjang tetap; buka di tab kedua →
jumlah di header ikut berubah. Commit: `feat(webclient): keranjang di localStorage`.

---

## 4. Tahap 4 — Auth & akun

- **`/daftar`**: nama, email, telepon, password, konfirmasi. zod: nama 2–255, email, telepon
  `^\+?[0-9\s-]{8,20}$`, password 8–128 berisi huruf **dan** angka (sama dengan 04 §5.1). Sukses → langsung
  login (autoSignIn) → kembali ke `next` atau `/`. Error `phone already exists` → pesan di field telepon.
  Log `auth.sign_up.success/failure`.
- **`/masuk`**: email, password. Gagal → "Email atau password salah". Log `auth.sign_in.*`.
- **`/akun`** (butuh login; belum login → redirect `/masuk?next=/akun`): form profil (nama, telepon;
  email read-only), form ganti password, tombol keluar (log `auth.sign_out`).
- Halaman `/masuk` dan `/daftar` untuk user yang sudah login → redirect `/akun`.

**Selesai jika:** daftar, keluar, masuk, ubah profil, ganti password berjalan terhadap backend dev; cookie
`khena.session_token` terbentuk di domain API. Commit: `feat(webclient): daftar, masuk, dan akun`.

---

## 5. Tahap 5 — Checkout & pembayaran

### 5.1 Penyimpanan order lokal

Port `OrderBookmarkStorage`: `add({ invoiceNumber, trackingToken, createdAt })`, `list()`, `find(invoice)`.
Adapter `localStorage` key `khena.orders.v1`, maksimal 20 terbaru. Token ini rahasia pelacakan: **jangan**
dikirim ke log.

### 5.2 Halaman `/checkout`

Keranjang kosong → redirect `/keranjang`.

| Bagian | Isi |
|---|---|
| Data pembeli | nama, email, telepon. Kalau login: prefill dari sesi (masih boleh diubah) |
| Alamat | alamat, kota, provinsi, kode pos (5 digit), catatan pengiriman (opsional) |
| Ongkir | Otomatis dihitung (`POST /checkout/shipping-cost`) saat kode pos valid, debounce 500 ms, dan setiap keranjang berubah. Tampilkan "Menghitung…", hasil `formatRupiah`, atau error `SHIPPING_ERROR` → "Ongkir ke kode pos ini tidak tersedia" |
| Ringkasan | baris keranjang, subtotal, ongkir, total |
| Tombol | "Bayar sekarang" (nonaktif sampai ongkir berhasil dihitung dan form valid) |

Submit (`useMutation`, `meta.action: "order.checkout.create"`):

1. `POST /api/checkout` dengan `toCheckoutItems(cart)`.
2. Sukses: simpan bookmark `{ invoiceNumber, trackingToken }`, **kosongkan keranjang**, lalu
   `window.location.assign(redirectUrl)` (halaman Snap Midtrans; dengan provider fake langsung ke `/checkout/selesai`).
3. Gagal `BAD_REQUEST` stok/produk → tampilkan pesan di atas form + tautan kembali ke keranjang (keranjang
   **tidak** dikosongkan). `PAYMENT_ERROR` → "Pembayaran gagal dibuat, silakan coba lagi".

### 5.3 Halaman `/checkout/selesai`

Midtrans mengarahkan ke `MIDTRANS_FINISH_REDIRECT_URL?order_id=<invoice>&...`.

1. Ambil `order_id`. Cari bookmark → `GET /api/orders/track/:inv?token=`. Tidak ada bookmark tapi user
   login → `GET /api/me/orders/:inv`. Keduanya tidak bisa → pesan "Pesanan tidak ditemukan di perangkat ini" +
   tautan ke `/pesanan`.
2. Tampilkan status: `paid` → "Pembayaran berhasil"; `unpaid` → "Menunggu pembayaran" + tombol "Bayar sekarang"
   (kalau `paymentUrl`); `expired`/`failed` → "Pembayaran tidak berhasil, pesanan dibatalkan".
3. Selama `unpaid`, refetch tiap 5 detik maksimal 12 kali (webhook bisa terlambat).
4. Ringkasan item dan total.

### 5.4 Halaman `/pesanan` dan `/pesanan/[invoice]`

- `/pesanan`: kalau login → tabel "Pesanan akun saya" (`/api/me/orders`, pagination). Selalu tampilkan juga
  "Pesanan di perangkat ini" dari bookmark (status diambil per item lewat track).
- `/pesanan/[invoice]`: login & milik user → `me`; selain itu bookmark → track; selain itu 404 lokal.
  Tampilkan status order (label dari `domain/order/order-status.ts`: Menunggu, Diproses, Dikirim, Selesai,
  Dibatalkan), status bayar, resi (kalau ada), item, total, alamat (hanya data `me`), tombol "Bayar sekarang".

**Selesai jika:** dengan backend dev (`PAYMENT_PROVIDER=fake`, `SHIPPING_PROVIDER=fake`): checkout tamu →
diarahkan ke `/checkout/selesai` → "Menunggu pembayaran"; kirim webhook `settlement` (06 §5.2) → dalam ≤ 5
detik berubah "Pembayaran berhasil"; keranjang kosong; pesanan muncul di `/pesanan` (perangkat ini). Checkout
sebagai user login → data terisi otomatis dan pesanan muncul di "Pesanan akun saya".
Commit: `feat(webclient): checkout, pembayaran, dan pesanan`.

---

## 6. Tahap 6 — E2E Playwright

### 6.1 Konfigurasi

Sama dengan 07 §7.1, dengan perbedaan:

| Item | Nilai |
|---|---|
| `baseURL` | `http://localhost:3100` |
| webServer ke-2 | `command: "bunx next dev --port 3100"`, `url: "http://localhost:3100"`, `env: { NEXT_PUBLIC_API_BASE_URL: "http://localhost:5100", NEXT_PUBLIC_APP_URL: "http://localhost:3100", NEXT_PUBLIC_MEDIA_BASE_URL: "http://localhost:9010/khena-media-test" }` |
| script | `"test:e2e": "bun run --cwd ../backend db:reset:test && playwright test"` |
| timeout navigasi | `navigationTimeout: 30_000` (kompilasi dev Next pertama kali lambat) |

> `next dev` tidak bisa berjalan dua kali di folder yang sama. **Hentikan `bun run dev` sebelum e2e.**
> Kalau versi Next ini mendukung `distDir` terpisah untuk dev, **jangan** mengakalinya: cukup hentikan dev server.

Helper `e2e/helpers/api.ts`: `payOrderViaWebhook(request, invoice, total)` (sama dengan 07 §7.2).

### 6.2 Skenario wajib

| File | Skenario |
|---|---|
| `catalog.spec.ts` | Beranda menampilkan 3 produk seed published, tidak ada "Lemari Delta"; filter kategori Sofa; cari "meja"; urut harga termurah (urutan kartu benar); detail Sofa Alpha: ganti varian mengubah harga/stok, varian Putih "Stok habis" & tombol nonaktif; detail Kursi Gamma tidak punya varian Oak; slug tidak ada → halaman 404 |
| `cart.spec.ts` | Tambah Kursi Gamma 2 → badge header 2; ubah jumlah; hapus; reload → tetap; keranjang kosong → tombol checkout tidak ada |
| `checkout-guest.spec.ts` | Isi form tamu (email unik) → ongkir tampil → bayar → `/checkout/selesai` "Menunggu pembayaran" → webhook settlement via API → "Pembayaran berhasil"; keranjang kosong; `/pesanan` menampilkan invoice |
| `checkout-errors.spec.ts` | Kode pos `123` → error validasi; kode pos `99999` → "Ongkir … tidak tersedia" dan tombol bayar nonaktif; jumlah melebihi stok (atur keranjang lewat `localStorage` di `page.addInitScript`: Meja Beta qty 50) → pesan stok, keranjang tidak dikosongkan |
| `auth.spec.ts` | Daftar (email & telepon unik) → menu akun tampil; keluar; masuk password salah → error; masuk benar; daftar dengan telepon yang sama → error di field telepon; `/akun` tanpa login → redirect `/masuk?next=/akun` |
| `checkout-user.spec.ts` | Login → checkout: nama/email/telepon terisi otomatis → bayar → webhook → pesanan muncul di "Pesanan akun saya" dan detailnya menampilkan alamat |
| `logging.spec.ts` | Setelah buka beranda & tambah ke keranjang, `POST /api/logs` berisi `page.view` dan `ui.add_to_cart.click`, dan **tidak** berisi tracking token / nomor telepon |

**Selesai jika:** `bun run --cwd apps/webclient test:e2e` hijau dua kali berturut-turut, `bun run test:e2e`
(root, kedua app berurutan) hijau, `bun run verify` hijau. Tulis `apps/webclient/README.md` (struktur, ENV,
perintah, catatan Next.js) dan perbarui status 08 di `docs/instruksi/README.md`.
Commit: `test(webclient): e2e playwright`.

---

## 7. Di Luar Scope (JANGAN dikerjakan)

- Kode promo, wishlist, collection, CMS halaman (hero dari backend), karier, form kontak → 09.
- Lupa password (butuh email) → 09.
- Snap.js popup (MVP memakai redirect `redirectUrl`).
- Menyimpan keranjang di backend / sinkron antar perangkat.
- PWA, i18n selain bahasa Indonesia, analytics pihak ketiga.
