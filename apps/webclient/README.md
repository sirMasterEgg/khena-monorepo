# Webclient (storefront Khena)

Toko online untuk pembeli, tampilannya identik dengan website lama (`khena-website`) tetapi datanya dari
backend monorepo: katalog, wishlist, keranjang, checkout + pembayaran Midtrans, akun, halaman info, dan kontak.
Next.js 16 (App Router, tanpa cache data: semua halaman dirender per request, K61) + Tailwind v4 + TanStack Query +
better-auth client. UI berbahasa Inggris.

## Menjalankan

```bash
bun install                      # dari root monorepo
cp apps/webclient/.env.example apps/webclient/.env
bun run --cwd apps/webclient dev # http://localhost:3000 (backend harus jalan di NEXT_PUBLIC_API_BASE_URL)
```

## ENV

| Variabel | Fungsi |
|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | Base URL backend, tanpa `/api` |
| `NEXT_PUBLIC_APP_URL` | URL publik situs ini (dipakai tautan reset password) |
| `NEXT_PUBLIC_MEDIA_BASE_URL` | Base URL publik gambar (sama dengan `MEDIA_PUBLIC_BASE_URL` backend). Gambar dimuat browser langsung dari URL aslinya, tanpa `/_next/image` |
| `NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER` | Nomor WhatsApp toko untuk tautan wa.me di footer: 62 diikuti 8-13 digit, tanpa spasi/tanda. Dibaca dan di-inline saat `next build`: build production **gagal** kalau kosong/placeholder (K47). `next dev`, e2e, dan parity boleh memakai placeholder |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Site key widget Cloudflare Turnstile (K62). Di-inline saat `next build`: build production **gagal** kalau kosong atau kunci uji Cloudflare. Di luar production, nilai kosong berarti kunci uji yang selalu lolos |

ENV hanya dibaca di `src/infrastructure/config/env.ts` (pengecualian: `next.config.ts`).

## Perintah

| Perintah | Isi |
|---|---|
| `bun run dev` / `build` / `start` | Next.js |
| `bun run typecheck` | `next typegen && tsc --noEmit` |
| `bun run test:e2e` | Reset DB test lalu Playwright (backend e2e :5100 + `next dev` :3100; ubah dengan `E2E_API_PORT`/`E2E_APP_PORT`) |

E2e butuh internet: form memuat widget dari `challenges.cloudflare.com` dengan kunci uji.

**Hentikan `bun run dev` sebelum `test:e2e`**: `next dev` tidak bisa berjalan ganda di folder yang sama.
Spesifikasi yang mengirim file (CV, lampiran kontak) butuh MinIO di :9010 dan hanya jalan dengan
`E2E_OBJECT_STORAGE=1`. Spesifikasi katalog (`info.spec.ts`) selalu butuh MinIO: ia mengupload PDF
katalog lewat CMS.

## Route

| Route | Isi |
|---|---|
| `/` | Landing (konten CMS `home`, fallback bila CMS kosong) |
| `/shop`, `/categories`, `/collections` | Katalog, kategori, koleksi (filter, sort, paginasi lewat query backend) |
| `/product/[sku]` | Detail produk + wishlist (wajib login) |
| `/checkout`, `/checkout/finish` | Checkout dua langkah (detail, review + ongkir + promo) dan halaman hasil pembayaran |
| `/account`, `/account/orders/[invoice]` | Profil, ganti password, dan daftar pesanan (login); detail pesanan lewat login, token `?token=`, atau bookmark |
| `/forgot-password`, `/reset-password` | Lupa dan reset password (email lewat Mailer backend) |
| `/info/[slug]` | faq, care, shipping, returns, assembly, contract (CMS `GET /api/pages`), career, catalogue, terms, privacy |
| `/contact`, `/showroom`, `/about` | Kontak (`POST /api/inquiries`), showroom dan tentang kami (statis) |

Sign in, sign up, dan keranjang berupa drawer (`UiProvider`); `?auth=signin|signup` dan `?cart=open` membukanya
(`UrlOverlayTrigger`). URL lama berbahasa Indonesia (`/produk`, `/masuk`, `/daftar`, `/keranjang`, `/akun`,
`/pesanan`, `/checkout/selesai`) dialihkan 308 di `next.config.ts`.

## Struktur

```
src/app/                 route tipis (merangkai komponen dan memanggil use case)
src/domain/              entitas dan aturan murni: cart, order-status, harga, aturan lampiran
src/application/         port + use case (fungsi menerima repository) dan AppError
src/infrastructure/      http client, repository, mapper DTO @khena/shared, localStorage, better-auth gateway, logger, env
src/presentation/        components, hooks, providers, lib
src/container.server.ts  composition root server component (konten publik, tanpa cookie)
src/container.client.ts  composition root browser (semua; aman diimpor saat SSR)
```

Arsitektur dicek `bun run arch` dari root.

## Alur data

- Konten publik (katalog, CMS, lowongan): server component -> `containerServer` -> `fetch` dengan `no-store` (K61),
  jadi perubahan admin tampil pada refresh berikutnya. Jangan menambah cache tanpa persetujuan owner.
- Aksi pengguna (auth, wishlist, checkout, form publik): browser -> `containerClient` (http client dengan cookie sesi).
- Keranjang: localStorage `khena.cart.v1`, dibungkus `CartProvider`. Order tamu: bookmark `khena.orders.v1`
  (invoice + tracking token, maks 20); token tidak pernah masuk log.
- Checkout: `POST /api/checkout` -> redirect ke `redirectUrl` (Snap, atau `/checkout/finish` pada provider fake).
- Form publik, sign in, daftar, lupa password, dan checkout meminta token Turnstile tepat sebelum request (`useCaptcha`,
  K62-K64). Script Cloudflare baru dimuat saat form disentuh; kotak centang hanya tampil bila diminta Cloudflare.
- Log aksi: `POST /api/logs` (`source: "webclient"`), `page.view` lewat `PageView` di `AppProviders`.

## Parity visual

Harness mengganti script Turnstile dengan tiruan (`stubTurnstile`), karena yang asli menolak jam browser yang dibekukan.
`tools/visual-parity` membandingkan tampilan webclient dengan website lama memakai mock API yang sama
(fixture di `tools/visual-parity/fixtures`, dibuat ulang dengan `bun tools/visual-parity/generators/index.ts`).
Jalankan dari root: `bun run parity`. Baseline website lama dibuat ulang per test (`update-old-baselines.sh`,
satu proses Playwright per test) karena `next dev` lama menyimpan cache fetch selama server hidup.
Jangan menjalankan parity bersamaan dengan e2e atau dengan agen lain: port mock (5998, 5999, 9000) dipakai bersama.
