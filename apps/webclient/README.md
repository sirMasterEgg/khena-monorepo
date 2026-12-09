# Webclient (storefront Khena)

Toko online untuk pembeli: katalog, keranjang, daftar/masuk, checkout + pembayaran Midtrans, dan riwayat pesanan.
Next.js 16 (App Router, Cache Components) + Tailwind v4 + TanStack Query + better-auth client.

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
| `NEXT_PUBLIC_APP_URL` | URL publik situs ini |
| `NEXT_PUBLIC_MEDIA_BASE_URL` | Base URL publik gambar (sama dengan `MEDIA_PUBLIC_BASE_URL` backend); dipakai `images.remotePatterns` |

ENV hanya dibaca di `src/infrastructure/config/env.ts` (pengecualian: `next.config.ts`).

## Perintah

| Perintah | Isi |
|---|---|
| `bun run dev` / `build` / `start` | Next.js |
| `bun run typecheck` | `next typegen && tsc --noEmit` |
| `bun run test:e2e` | Reset DB test lalu Playwright (backend e2e :5100 + `next dev` :3100) |

**Hentikan `bun run dev` sebelum `test:e2e`**: `next dev` tidak bisa berjalan ganda di folder yang sama.

## Struktur

```
src/app/                 route tipis (hanya merangkai view); label route berbahasa Indonesia
src/domain/              cart, order-status, pricing (murni, tanpa framework)
src/application/         port + use case (catalog, order, cart) dan AppError
src/infrastructure/      http client, repository, localStorage, better-auth gateway, logger, env
src/presentation/        components, hooks, providers, views, lib
src/container.server.ts  composition root server component (katalog saja, tanpa cookie)
src/container.client.ts  composition root browser (semua; aman diimpor saat SSR)
```

Arsitektur dicek `bun run arch` dari root.

## Catatan Next.js (Cache Components)

- Data dinamis (fetch, `searchParams`, `params`) harus di dalam `<Suspense>`; halaman memakai fallback "Memuat…".
- Jangan memakai `new Date()`/`Math.random()` saat prerender (komponen server/shared); hitung di client atau dalam effect.
- Keranjang dibaca dari localStorage lewat `useSyncExternalStore`; `useCart().ready` bernilai false sampai hidrasi
  selesai, jadi logika redirect (mis. keranjang kosong) harus menunggu `ready`.
- `container.client.ts` tidak boleh mengakses `window` saat import.

## Alur data

- Katalog publik: server component → `containerServer` (fetch tanpa cookie).
- Keranjang: localStorage `khena.cart.v1`; refresh harga/stok per slug saat `/keranjang` dibuka.
- Checkout: `POST /api/checkout` → redirect ke `redirectUrl` (Snap, atau `/checkout/selesai` pada provider fake).
- Pesanan tamu: bookmark `khena.orders.v1` (invoice + tracking token, maks 20); token tidak pernah masuk log.
- Log aksi: `POST /api/logs` (`source: "webclient"`), `page.view` via `<PageView route="..." />` di tiap page.
