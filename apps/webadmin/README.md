# @khena/webadmin

Dashboard admin Khena. Vite + React + TypeScript + Mantine. Port dev `5173`, port e2e `5174`.
Semua data berasal dari backend (`apps/backend`); tidak ada data dummy.

## Menjalankan

```bash
bun run db:up                                    # dari root: Postgres + MinIO
cp apps/webadmin/.env.example apps/webadmin/.env
bun run --cwd apps/backend seed --sample         # admin@khena.local / password123 + data contoh
bun run dev                                      # backend :5000 dan webadmin :5173
```

| Perintah | Fungsi |
|---|---|
| `bun run --cwd apps/webadmin dev` | Server Vite (`:5173`) |
| `bun run --cwd apps/webadmin build` | Typecheck + build produksi |
| `bun run --cwd apps/webadmin test:e2e` | Reset DB `khena_test` + seed, lalu Playwright (backend `:5100`, webadmin `:5174`) |

E2E butuh `bun run db:up` dan internet (widget dimuat dari `challenges.cloudflare.com`). Jalankan setelah menghentikan `bun run dev`.

## ENV

| Variabel | Contoh | Keterangan |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:5000` | Base URL backend, tanpa `/api` dan tanpa trailing slash. Dibaca hanya di `infrastructure/config/env.ts` |
| `VITE_TURNSTILE_SITE_KEY` | `1x00000000000000000000AA` | Site key widget Cloudflare Turnstile di halaman login (K66). `vite build` **gagal** kalau kosong atau kunci uji. Di luar build, nilai kosong berarti kunci uji yang selalu lolos |

## Struktur (clean architecture)

```
src/
├── domain/          aturan murni untuk UI: permission (can/canAny), transisi status order, aturan SKU/harga
├── application/     port (repository, auth gateway, logger) + use case (fungsi tipis) + AppError
├── infrastructure/  axios client, csrf store, repository HTTP, better-auth client, logger HTTP
├── presentation/    halaman, komponen, hook TanStack Query, store sesi (zustand), router
└── container.ts     composition root: satu-satunya tempat adapter dibuat
```

Presentation tidak boleh mengimpor infrastructure (diperiksa `bun run arch`); ia mengambil dependency dari `container.ts`.

## Auth dan CSRF

- Login lewat better-auth client (`/api/admin/auth`), sesi di cookie httpOnly `khena-admin.session_token`.
- Token CSRF diambil dari body `GET /api/admin/auth/csrf` dan disimpan **di memori** (`csrf-store.ts`; cookie CSRF httpOnly tidak
  bisa dibaca JS). Interceptor menambahkan `X-CSRF-Token` untuk method selain GET/HEAD/OPTIONS. Kalau backend menjawab
  `403 invalid csrf token`, token diambil ulang dan request diulang sekali.
- 401 dari API mana pun mereset sesi dan mengarahkan ke `/login?next=<path>`.
- Menu dan tombol aksi disembunyikan sesuai permission (`IfCan`, `RequirePermission`); backend tetap penjaga utama.

## Pola modul

1. **Port** di `application/ports/<modul>-repository.port.ts`.
2. **Adapter** `infrastructure/repositories/http-<modul>.repository.ts` (`getList`, `getData`, `sendData`).
3. **Use case** `application/<modul>/*.use-cases.ts`: fungsi tipis yang menormalisasi input.
4. **Container**: daftarkan adapter.
5. **Hook** `presentation/hooks/<modul>.ts`: query key, `useQuery`, dan `useMutation` dengan `meta: { action }`
   (sama dengan nama use case backend, mis. `catalog.category.create`). `meta.action` wajib (tipe ditegakkan di `query-client.ts`).
6. **Halaman** `presentation/pages/<modul>/`: filter dan halaman disimpan di query string URL, form RHF + zod,
   error `VALIDATION_ERROR` dipetakan ke field (`form-errors.ts`), notifikasi, dan pesan error berbahasa Indonesia
   (`lib/error-message.ts`).

## Log

`HttpActionLogger` mengirim batch ke `POST /api/logs` (tiap 5 detik, ≥ 20 entri, `pagehide`, dan saat tab disembunyikan)
dengan `fetch keepalive`. Event: `page.view` (pola route), `<aksi>.success|failure` dari `meta.action` mutation,
`query.failure`, `auth.*`, dan `app.error`. Password, token, dan isi form tidak pernah dikirim.

## E2E

Playwright terhadap backend sungguhan (`PAYMENT_PROVIDER=fake`, `SHIPPING_PROVIDER=fake`, bucket `khena-media-test`).
Spesifikasi di `e2e/`: auth, kategori, produk (stok + upload), order (webhook + status), RBAC, dan log.
Selector memakai role/label/testid, bukan kelas CSS Mantine. Data uji memakai nama unik.
