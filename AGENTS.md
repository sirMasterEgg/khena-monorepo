# Panduan untuk Agen AI — Khena Monorepo

Sebelum menulis kode apa pun:

1. Baca `docs/instruksi/README.md` (urutan instruksi dan statusnya).
2. Baca `docs/instruksi/00-aturan-global.md` (aturan yang berlaku untuk SEMUA pekerjaan:
   clean architecture, envelope API, soft delete, audit actor, logging, testing, git).
3. Kerjakan instruksi bernomor berikutnya yang statusnya "Belum", tahap demi tahap.

Aturan singkat (detail di 00):

- Bun + Turborepo. Pakai `bun`, jangan npm/pnpm/yarn.
- Verifikasi sebelum commit: `bun run check` lalu `bun run verify`.
- Satu commit per tahap, pesan Conventional Commits berbahasa Indonesia. **Jangan push.**
- Ragu atau kondisi tidak sesuai instruksi → berhenti dan tanya owner (format di README instruksi).
- `apps/webclient` memakai Next.js versi baru: baca `apps/webclient/AGENTS.md` dan
  `apps/webclient/node_modules/next/dist/docs/` sebelum menulis kode Next.
