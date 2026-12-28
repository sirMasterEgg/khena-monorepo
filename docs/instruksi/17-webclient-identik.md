# 17 — Webclient Identik (Storefront persis khena-website)

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.
> **Wajib**: baca `apps/webclient/AGENTS.md` dan dokumentasi di `apps/webclient/node_modules/next/dist/docs/`
> sebelum menulis kode Next (versi Next baru). Website lama memakai Next 16.2, monorepo memakai versi yang
> lebih baru: API yang berubah ikuti dokumentasi versi monorepo.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **16**.
- Pola yang dipakai ulang: layer webclient [08 §0](08-webclient.md#0-ringkasan), keranjang domain
  [08 §3.1](08-webclient.md#31-domain-domaincartcartts-murni), checkout [08 §5](08-webclient.md#5-tahap-5--checkout--pembayaran),
  harness parity [10 §1](10-fondasi-paritas-ui.md#1-tahap-1--repo-lama-dan-harness-screenshot-banding).
- Backend yang dipakai: API publik katalog [11 §6](11-backend-katalog-lanjutan-media.md#6-tahap-6--api-publik-katalog-versi-lama),
  promo [14 §2.3](14-customer-diskon.md#23-endpoint), CMS/karier/inquiry/lead/newsletter [16](16-cms-karier-pesan-dashboard.md).
- Referensi lama: seluruh `../khena-website/` (`app/`, `presentation/`, `application/`, `domain/`,
  `infrastructure/api/schemas`, `infrastructure/api/mappers`, `app/globals.css`, `next.config.ts`, `public/`).
- Keputusan owner: K18, K19, K20, **K24** (route lama + drawer + riwayat order di `/account`), K25, K26, K28.

## 0. Ringkasan

### Route

| Route lama = baru | Isi | Menggantikan route 08 |
|---|---|---|
| `/` | Landing (CMS) | `/` |
| `/shop` | Katalog + filter + paginasi | `/produk` |
| `/categories` | Daftar kategori per room | - |
| `/collections` | Daftar collection | - |
| `/product/[sku]` | Detail produk (base SKU) | `/produk/[slug]` |
| `/account` | Profil + **tab Orders** (riwayat order, K24) | `/akun`, `/pesanan` |
| `/account/orders/[invoice]` | Detail order (gaya website lama, **tanpa** padanan lama) | `/pesanan/[invoice]` |
| `/checkout`, `/checkout/finish` | Checkout + kembalian Midtrans | `/checkout`, `/checkout/selesai` |
| `/forgot-password`, `/reset-password` | Lupa / reset password | - |
| `/about`, `/contact`, `/showroom` | Halaman statis + form kontak | - |
| `/info/[slug]` | faq, care, shipping, returns, assembly, contract (CMS), career, catalogue, dan halaman statis lama | - |
| (drawer) | Keranjang, akun (sign in / sign up), pencarian | `/keranjang`, `/masuk`, `/daftar` |

Route 08 yang digantikan me-redirect permanen (308) ke route baru lewat `next.config.ts` `redirects()`
(`/produk/:slug` → `/product/:slug`, karena backend menerima slug atau SKU). `/masuk` dan `/daftar` →
`/?auth=signin` / `/?auth=signup` yang membuka drawer akun; `/keranjang` → `/?cart=open`.

### Struktur dan aturan salin

| Lama (`../khena-website/`) | Baru (`apps/webclient/src/`) | Aturan |
|---|---|---|
| `domain/entities/*.ts`, `domain/services/product-sort.ts` | `domain/` | Salin (tipe/fungsi murni, K20) |
| `domain/repositories/*.ts`, `domain/services/*-service.ts` (interface) | `application/ports/` | Salin sebagai port |
| `application/use-cases/*.ts`, `application/hooks/use-saved-products.ts` | `application/` (hooks React tetap di `presentation/hooks/`) | Salin; import repository diganti port yang disuntik dari `container.ts` |
| `infrastructure/api/*`, `infrastructure/repositories/http-*`, `infrastructure/services/http-*` | `infrastructure/` | **Tulis ulang**: panggil API monorepo (envelope `@khena/shared`), petakan DTO → entitas lama. Skema zod lama dipakai sebagai daftar field yang harus terisi |
| `infrastructure/mock/*` | - | **Tidak** disalin. Data mock diganti backend (K22/K25). Konten statis halaman info (`info-pages.ts` bagian statis) dipindah ke `presentation/lib/static-info-pages.ts` (itu teks halaman, bukan data bisnis) |
| `presentation/**` | `presentation/**` | Salin. Import `@/infrastructure/*` diganti `@/container` |
| `app/**` | `app/**` | Salin; halaman tetap tipis |
| `app/globals.css`, `public/*`, `app/favicon.ico`, font di `app/layout.tsx`, `images` di `next.config.ts` | sama | Salin persis |
| `config/env*.ts` | `infrastructure/config/env.ts` | Gabungkan ke env monorepo (satu tempat baca env, 00 §9) |

Komponen 08 yang tidak dipakai lagi (`presentation/views/*`, `Header`, `Footer`, `ProductCard`, dll.) dihapus
di tahap terakhir.

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- Keranjang tetap `localStorage` (K10) dengan **logika domain 08** (`domain/cart/cart.ts`); hanya
  tampilannya yang memakai `cart-drawer.tsx` lama. Kunci storage tetap kunci 08.
- Wishlist: hanya untuk user login (seperti lama), disimpan backend (tahap 3).
- Riwayat order: tab "Orders" di `/account` dan halaman detail `/account/orders/[invoice]` dibangun dengan
  komponen lama (`Container`, `Eyebrow`, `Tile`, `Button`, `TextLink`, tipografi `font-display`), teks Inggris.
  Tidak ada baseline parity; owner meninjau manual. Pelacakan order guest (token 06) tetap tersedia lewat
  `/account/orders/[invoice]?token=...` tanpa login.
- `SIGNATURE_COLLECTION_VARIANT` dan interval carousel (site settings) menjadi konstanta di
  `presentation/lib/landing-variants.ts` (K25).

---

## 1. Tahap 1 — Shell storefront

1. Dependency (K28): `server-only` (kalau belum ada). Cek `package.json` lama; paket lain yang dipakai lama
   dan belum ada → berhenti dan tanya.
2. Salin `app/layout.tsx` (font Cormorant Garamond + DM Sans, `lang="en"`), `app/globals.css`, `app/error.tsx`,
   `app/not-found.tsx`, `public/`, `favicon.ico`.
3. Salin `presentation/components/{layout,ui,motion,icon.tsx,icons.ts}`, `presentation/lib/{cn,format,constants}.ts`,
   `presentation/providers/{app-providers,query-provider,toast-provider,ui-provider}.tsx`. Provider logger 08
   (`PageView`, `HttpActionLogger`) tetap dipasang di `app-providers.tsx`.
4. `infrastructure/http/server-fetch.ts` (import `server-only`): fetch server-side ke backend dengan
   `revalidate`/`tags` seperti lama (**diganti `no-store`** oleh [28](28-hapus-revalidate-storefront.md), K61). Kalau `env.parityMode` (`PARITY_MODE=1`), baca cookie `parity_scenario`
   dari `cookies()` dan teruskan sebagai header `x-parity-scenario` (10 §1.3).
5. Navigasi mega menu (`mega-menu.tsx`, `nav-links.tsx`): data dari `GET /api/categories` (room + kategori)
   dan `GET /api/collections` dengan batas yang sama dengan `http-navigation-repository.ts` lama.
6. `newsletter-form.tsx` di footer → `POST /api/newsletter/subscribe` (K25).
7. Halaman 08 sementara tetap berfungsi di dalam shell baru.

**Selesai jika:** `bun run verify` hijau; parity webclient: shell (navbar + footer) di halaman `/about`
(salin halaman about di tahap ini juga karena statis), mega menu SHOP terbuka, mobile menu terbuka (viewport
390×844), drawer pencarian terbuka. Commit: `feat(webclient): shell storefront identik khena-website`.

---

## 2. Tahap 2 — Landing, shop, categories, collections, search

| Halaman / komponen | Sumber data baru |
|---|---|
| `/` (`landing/*`) | `GET /api/pages?page=home`; produk "Designed for Life" via `GET /api/products/id/:id`; fallback lama (`landing-fallback.ts`) dipakai kalau section kosong |
| `/shop` (`shop/*`, `product-summary-card.tsx`) | `GET /api/products` dengan query filter lama; opsi filter dari endpoint taksonomi (kategori/room, collection, warna) sesuai `get-shop-filters.ts` lama |
| `/categories` | `GET /api/categories`; jumlah produk per kategori dari DTO (bukan mock) |
| `/collections` | `GET /api/collections` + produk per collection (`get-collection-catalog.ts`) |
| `search-overlay.tsx` | Client-side `GET /api/products?search=` lewat adapter **client** (bukan `server-fetch`) |

**Selesai jika:** `bun run verify` hijau; parity: landing (CMS terisi & fallback), shop (isi, kosong, filter
aktif, halaman 2), categories, collections, overlay pencarian dengan hasil; e2e `catalog.spec.ts` ditulis ulang
(buka shop, filter kategori, buka produk; filter tanpa hasil). Commit:
`feat(webclient): landing, shop, categories, dan collections identik`.

---

## 3. Tahap 3 — Detail produk dan wishlist

### 3.1 Backend wishlist (perubahan backend di instruksi ini)

| Hal | Aturan |
|---|---|
| Tabel `wishlists` | `id`, `user_id` text FK `auth_users`, `product_id` FK, audit. **Soft delete** + partial unique `(user_id, product_id)` where not deleted (09 §2) |
| Endpoint (aktor `user`, 401 kalau tamu) | POST `/api/wishlists` `{ sku }` (base SKU; sudah ada → 200 idempoten), GET `/api/wishlists` (ringkasan produk seperti `infrastructure/api/schemas/wishlist.ts` lama), DELETE `/api/wishlists/:sku` |
| Use case | `wishlist.item.add`, `.list`, `.remove` + unit test |

### 3.2 Halaman

`/product/[sku]`: `product/product-detail.tsx`, `lifestyle-slider.tsx`, `wishlist-button.tsx`; data
`GET /api/products/:sku` dan `/related`. Tombol "Add to cart" memakai use case keranjang 08 (cek stok varian).
`wishlist-provider.tsx` memakai endpoint 3.1.

**Selesai jika:** migrasi `wishlists`; `bun run verify` hijau; parity: PDP (varian diskon, varian stok habis,
produk tanpa gambar), tombol wishlist aktif; e2e: tambah ke keranjang dari PDP, wishlist sebagai tamu membuka
drawer sign in, wishlist sebagai user. Commit: `feat(webclient): detail produk dan wishlist identik`.

---

## 4. Tahap 4 — Drawer keranjang & akun, halaman akun, lupa password

### 4.1 Backend lupa password + mailer (K26)

1. Port `application/ports/mailer.port.ts`: `send({ to, subject, text, html }): Promise<void>`.
2. Adapter `infrastructure/mail/outbox-file-mailer.ts`: menulis JSON per email ke `apps/backend/.mail-outbox/<timestamp>-<id>.json`
   (folder di-`.gitignore`). Isi email boleh memuat link reset (ini bukan log; 00 §7.3 tetap berlaku: **jangan**
   mencatat link/token ke logger).
3. better-auth user: aktifkan `emailAndPassword.sendResetPassword` yang memanggil `Mailer` (lihat
   `../khena-backend/src/auth/user-auth.ts` baris `sendResetPassword`); `redirectTo` = `<WEB_URL>/reset-password`.
   Whitelist `hooks.before` (04) ditambah path `request-password-reset` dan `reset-password` (cek nama path di
   dokumentasi better-auth versi terpasang di `node_modules/better-auth`; kalau berbeda, ikuti dokumentasi).
4. ENV: `MAILER_DRIVER=outbox` (satu-satunya nilai valid di instruksi ini), `MAIL_FROM`.

### 4.2 Frontend

| Komponen lama | Catatan |
|---|---|
| `cart/cart-drawer.tsx`, `providers/cart-provider.tsx` | Provider membungkus domain keranjang 08 (jangan salin logika storage lama) |
| `account/account-drawer.tsx`, `providers/auth-provider.tsx`, `auth/require-auth.tsx` | Gateway better-auth user 08 (`basePath: "/api/auth"`); field `phone` |
| `account/account-page.tsx` | `/account`: profil (update nama & telepon lewat better-auth `updateUser`) + tab Orders baru (`GET /api/me/orders`) |
| `account/forgot-password-form.tsx`, `reset-password-form.tsx` | `/forgot-password`, `/reset-password` |
| (baru) detail order | `/account/orders/[invoice]`, data dari endpoint 06 (`/api/me/orders/:invoice` atau track dengan token) |

**Selesai jika:** `bun run verify` hijau; parity: drawer keranjang (kosong & isi), drawer akun (sign in, sign up,
error), `/account` tab profil, forgot & reset password; e2e `auth.spec.ts` & `cart.spec.ts` ditulis ulang +
`password-reset.spec.ts` (minta reset → baca file outbox terbaru → buka link → set password baru → login).
Commit: `feat(webclient): drawer keranjang dan akun, halaman akun, dan reset password`.

---

## 5. Tahap 5 — Checkout dan promo

Salin `checkout/checkout-flow.tsx`, `order-summary.tsx`, `payment-redirect.tsx`, `promo-code-field.tsx`,
`presentation/lib/checkout-errors.ts`, `app/checkout/page.tsx`, `app/checkout/finish/page.tsx`.

| Langkah | Backend |
|---|---|
| Ongkir | `POST /api/checkout/shipping-cost` (06) |
| Promo | `POST /api/promo/validate` (14) |
| Buat order | `POST /api/checkout` dengan `promoCode?` |
| Selesai | `/checkout/finish` membaca query Midtrans seperti lama **dan** menyimpan order lokal (08 §5.1) supaya guest bisa melacak |

`checkout-errors.ts` lama memetakan pesan error berbasis teks; ubah agar memakai `error.code` + `message`
backend (00 §4.2) tanpa mengubah teks yang ditampilkan.

**Selesai jika:** `bun run verify` hijau; parity: checkout kosong, terisi dengan promo valid, promo invalid,
ongkir gagal, halaman finish (paid, pending, cancelled); e2e `checkout-guest`, `checkout-user`,
`checkout-errors` ditulis ulang + skenario promo percentage. Commit: `feat(webclient): checkout dan promo identik`.

---

## 6. Tahap 6 — Halaman info, kontak, showroom, karier, katalog

| Halaman | Data |
|---|---|
| `/info/faq`, `care`, `shipping`, `returns`, `assembly`, `contract` | `GET /api/pages?page=<slug>` |
| `/info/career` (`career-page.tsx`, `career-application-form.tsx`) | `GET /api/careers`, `POST /api/careers/apply` (multipart CV) |
| `/info/catalogue` (`catalogue-page.tsx`, `catalogue-lead-form.tsx`) | `POST /api/leads` (K25) |
| `/info/<statis>` | `presentation/lib/static-info-pages.ts` |
| `/contact` (`contact-form.tsx`) | `POST /api/inquiries` (dengan lampiran kalau form lama punya) |
| `/showroom`, `/about` | Statis (salin) |

**Selesai jika:** `bun run verify` hijau; parity semua halaman di tabel (isi + state sukses/error form);
e2e `info.spec.ts` (kirim lamaran dengan PDF, kirim pesan kontak, minta katalog, langganan newsletter; masing-masing
satu skenario gagal validasi). Commit: `feat(webclient): halaman info, kontak, showroom, karier, dan katalog`.

---

## 7. Tahap 7 — Bersih-bersih dan verifikasi akhir

1. Hapus komponen/route 08 yang tidak dipakai (redirect di `next.config.ts` tetap).
2. Seluruh e2e webclient hijau; seluruh `bun run parity` (webadmin + webclient) hijau.
3. Perbarui `apps/webclient/README.md` (route, drawer, parity) dan status 17 di README instruksi.

**Selesai jika:** `bun run verify`, `bun run test:e2e`, `bun run parity` hijau. Commit:
`refactor(webclient): hapus tampilan 08 dan rapikan`.

## 8. Checklist pengujian manual

- [ ] Buka website lama (mock) dan baru berdampingan di 1440 px dan 390 px: navbar, mega menu, footer, landing identik.
- [ ] Animasi reveal/split headline berjalan sama saat scroll.
- [ ] Link lama `/produk/sofa-alpha` diarahkan ke `/product/sofa-alpha` dan halaman tampil.
- [ ] Guest checkout → `/checkout/finish` → buka detail order dengan token tanpa login.

## 9. Di Luar Scope (JANGAN dikerjakan)

- SMTP production (09 usulan 18).
- Verifikasi email saat daftar.
- SEO lanjutan selain `metadata` yang ada di lama.
