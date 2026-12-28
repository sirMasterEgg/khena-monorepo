# Khena Monorepo

Monorepo Khena: backend, dashboard admin, dan storefront.

| App / paket | Nama | Teknologi | Port |
|---|---|---|---|
| `apps/backend` | `@khena/backend` | Bun + Elysia + Drizzle + better-auth | 5000 |
| `apps/webadmin` | `@khena/webadmin` | Vite + React + Mantine | 5173 |
| `apps/webclient` | `@khena/webclient` | Next.js + Tailwind | 3000 |
| `packages/shared` | `@khena/shared` | TypeScript murni (envelope, enum, permission, log) | - |

## Prasyarat

- [Bun](https://bun.sh) 1.3 atau lebih baru
- Docker (untuk PostgreSQL dan MinIO lokal)

## Menjalankan untuk development

```bash
bun install
bun run db:up                      # PostgreSQL :5433 dan MinIO :9010 / :9011
cp apps/backend/.env.example apps/backend/.env
cp apps/webadmin/.env.example apps/webadmin/.env
cp apps/webclient/.env.example apps/webclient/.env
bun run dev                        # backend, webadmin, dan webclient sekaligus
```

## Perintah root

| Perintah | Fungsi |
|---|---|
| `bun run dev` | Menjalankan semua app (turbo) |
| `bun run build` | Build semua app. Butuh site key Turnstile **asli** di `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (webclient) dan `VITE_TURNSTILE_SITE_KEY` (webadmin); kunci uji dan nilai kosong ditolak |
| `bun run check` | Biome: format + lint + organize imports (menulis perbaikan) |
| `bun run verify` | `biome ci` + pemeriksa arsitektur + typecheck + unit test |
| `bun run arch` | Memeriksa aturan clean architecture |
| `bun run typecheck` | Typecheck semua app |
| `bun run test` | Unit test (shared dan backend) |
| `bun run test:e2e` | E2E Playwright webadmin dan webclient (butuh docker dan internet) |
| `bun run db:up` / `bun run db:down` | Menyalakan / mematikan layanan docker |

## Dokumentasi

Instruksi implementasi dan aturan global ada di [`docs/instruksi/README.md`](docs/instruksi/README.md).
