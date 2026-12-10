# 16 — CMS, Karier, Pesan, Lead & Newsletter, Dashboard, Users & Roles (Backend + Webadmin)

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **15**.
- Pola yang dipakai ulang: upload + validasi tipe file [05 §5.2](05-backend-katalog-media.md#52-use-case-catalogproduct_imageupload),
  media library [11 §2](11-backend-katalog-lanjutan-media.md#2-tahap-2--media-library), RBAC & administrator [04](04-backend-auth-rbac.md),
  halaman identik [10 §0](10-fondasi-paritas-ui.md#cara-kerja-identik-100-di-seri-1017).
- Referensi lama:
  - Backend: `../khena-backend/src/services/{page,public-page,job,public-career,applicant,public-attachment,inquiry,public-inquiry,department,employment-type,dashboard,role,administrator}.service.ts`,
    `src/models/{page,page-content,job,applicant,inquiry,external-attachment,department,employment-type}.model.ts`.
  - Webadmin: `../khena-backpanel/src/pages/{pages,jobs,applications,messages,dashboard,settings/users}/*`,
    `src/pages/{Dashboard,Home}.tsx`, `src/hooks/useJobMasterOptions.ts`, `src/api/{pages,jobs,applicants,inquiries,dashboard,roles,administrators,permissions,departments,employmentTypes}.ts`.
- Keputusan owner: K18–K23, **K25** (lead & newsletter), K28.

## 0. Ringkasan

| Modul | Backend | Webadmin route |
|---|---|---|
| CMS halaman | `pages` (page + section, `data` jsonb, status) + upload gambar/file per section | `/pages`, `/pages/:section`, `/pages/:section/:sectionKey` |
| Karier | `departments`, `employment_types` (daftar tetap), `jobs`, `applicants` + CV | `/jobs`, `/jobs/new`, `/jobs/:id/edit`, `/applications` |
| Pesan kontak | `inquiries` + lampiran | `/messages`, `/messages/:id` |
| Lead & newsletter (baru, K25) | `leads`, `newsletter_subscribers` | `/newsletter` (tab Subscribers dan Catalogue Requests) |
| Dashboard | Agregat order/produk/stok | `/` (Dashboard), `/pending-tasks` |
| Users & Roles | Endpoint 04 (sudah ada) | `/settings/users`, `/settings/users/:tab` (menggantikan `/settings/roles` & `/settings/administrators` 07) |
| Settings placeholder | - | `/settings/general`, `/settings/payments`, `/settings/integrations`, `/settings/shipping` |

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- Tabel yang di project lama tanpa audit/hard delete (`applicants`, `inquiries`, `external_attachments`)
  di monorepo **memakai audit + soft delete** (09 §2). Baris yang dibuat pengunjung memakai actor
  `guest:<email>` (email dari form, lowercase).
- File lampiran pengunjung (CV, lampiran pesan) disimpan di tabel `attachments` dan **tidak** pernah diberi
  URL publik: admin mengunduh lewat backend yang memeriksa permission.
- Isi `data` CMS mengikuti tipe `PageContentMap` di `../khena-backend/src/models/page-content.model.ts`.
  Salin tipe-tipe itu ke `@khena/shared/dto/page-content.ts` (TypeScript murni) dan validasi bentuknya di
  presentation backend (skema `t`) per kombinasi page + section.
- Gambar CMS disimpan sebagai **object key** dengan penanda `storage:<key>` di dalam `data`; endpoint
  membaca mengganti penanda menjadi URL publik (`FileStorage.publicUrl`). Upload memakai mekanisme
  `@file:<fieldName>` lama (multipart: field `data` = JSON string, file-file lain dirujuk oleh `@file:<nama field>`).
  Objek yang tidak lagi dirujuk **tidak** dihapus dari storage (berbeda dengan lama).

---

## 1. Tahap 1 — Backend CMS halaman

| Tabel | Kolom |
|---|---|
| `pages` | `id`, `page` varchar(50), `section` varchar(50), `data` jsonb, `status` varchar(30) (`draft`/`published`), audit. Partial unique `(page, section)` |

Registry: `page: ["create","read","update"]`.

| `name` | Endpoint | Aturan (`page.service.ts`) |
|---|---|---|
| `cms.page.create` | POST `/api/admin/pages` (multipart: `page`, `section`, `status`, `data`, file `@file:*`) | Kombinasi page+section harus dikenal di `PageContentMap`; duplikat → 409 |
| `cms.page.list` | GET `/api/admin/pages?page=` | |
| `cms.page.get` | GET `/api/admin/pages/:id` | |
| `cms.page.update` | PATCH `/api/admin/pages/:id` (multipart sama) | `data` replace penuh |
| `cms.public_page.list` | GET `/api/pages?page=&section=` (publik) | Hanya `published`; penanda `storage:` → URL |

Validasi file: gambar (`image/jpeg|png|webp`) maks 5 MB; untuk section `assembly/manuals` juga
`application/pdf` maks 20 MB. Key: `pages/<page>/<section>/<ids.next()>.<ext>`.

Seed `--sample`: isi semua section `home`, `faq`, `care`, `shipping`, `returns`, `assembly`, `contract` dengan
contoh teks dari fallback website lama (`../khena-website/presentation/lib/{landing-fallback,info-fallback}.ts`),
status `published`, tanpa gambar.

**Selesai jika:** migrasi `pages`; `bun run verify` hijau (penanda `@file` diganti, kombinasi tak dikenal
ditolak, publik tidak melihat draft). Commit: `feat(backend): cms halaman`.

---

## 2. Tahap 2 — Backend karier, pesan, lead, newsletter

### 2.1 Tabel

| Tabel | Kolom |
|---|---|
| `attachments` | `id`, `object_key` varchar(500), `original_name` varchar(255), `mime_type` varchar(100), `size_bytes` integer, audit |
| `departments` | `id`, `name` varchar(120), audit. Seed: daftar dari seed/kode lama (kalau tidak ada di kode lama, berhenti dan tanya) |
| `employment_types` | `id`, `name` varchar(120), audit. Seed: idem |
| `jobs` | `id`, `title` varchar(255), `slug` varchar(255), `department_id` FK, `employment_type_id` FK, `location` varchar(255), `status` varchar(30) (`open`/`closed`), `role_description` text, `requirements` text, `benefits` text null, audit. Partial unique `slug` |
| `applicants` | `id`, `job_id` FK null, `name`, `email` (lowercase), `phone`, `description` text null, `cv_attachment_id` FK null, audit |
| `inquiries` | `id`, `name`, `email`, `phone`, `subject` varchar(255), `message` text, `attachment_id` FK null, `read_at`/`starred_at`/`replied_at` timestamptz null, audit |
| `leads` | `id`, `first_name`, `last_name`, `email`, `phone` null, `country`, `industry`, `marketing_consent` boolean, `privacy_consent` boolean (harus true), audit |
| `newsletter_subscribers` | `id`, `email` (lowercase), `source` varchar(30) default `footer`, audit. Partial unique `email` |

Registry: `job: ["create","read","update","delete"]`, `department: ["read"]`, `employment_type: ["read"]`,
`applicant: ["read","delete"]`, `inquiry: ["read","update","delete"]`, `lead: ["read","delete"]`,
`newsletter: ["read","delete"]`.

### 2.2 Endpoint

| Method & path | Aktor / permission | Aturan |
|---|---|---|
| GET `/api/admin/departments`, `/api/admin/employment-types` | `department.read` / `employment_type.read` | |
| POST/GET `/api/admin/jobs`, GET `/summary`, GET/PATCH/DELETE `/:id` | `job.*` | `job.service.ts`; slug otomatis dari judul |
| GET `/api/careers`, GET `/api/careers/:idOrSlug` | publik | Hanya `open` |
| POST `/api/careers/apply` (multipart: `jobId`, `name`, `email`, `phone`, `description?`, `cv`) | publik, actor `guest:<email>` | CV: PDF/DOC/DOCX sesuai `public-attachment.service.ts`, maks sesuai lama; job harus `open` (404) |
| GET `/api/admin/applicants`, DELETE `/:id`, GET `/:id/cv` | `applicant.read` / `.delete` | `/cv` dan `/attachment` = respons file (K29) |
| POST `/api/inquiries` (multipart, lampiran opsional) | publik, actor guest | Field & batas dari `public-inquiry.service.ts` |
| GET `/api/admin/inquiries` (filter `read`, `starred`, `replied`, search), GET `/:id`, POST `/:id/read`, POST `/:id/star`, POST `/:id/reply`, DELETE `/:id`, GET `/:id/attachment` | `inquiry.*` | `reply` hanya mengisi `replied_at` (lama tidak mengirim email); `star` toggle seperti lama |
| POST `/api/leads` | publik, actor guest | `privacyConsent` wajib true (`BusinessRuleError("privacy consent is required")`) |
| POST `/api/newsletter/subscribe` `{ email }` | publik, actor guest | Email sudah terdaftar → **200** sukses tanpa duplikat (jangan membocorkan keberadaan email) |
| GET `/api/admin/leads`, DELETE `/:id`; GET `/api/admin/newsletter-subscribers`, DELETE `/:id` | `lead.*` / `newsletter.*` | Paginasi + search |

Semua endpoint publik POST di atas memakai rate limit yang sama dengan `/api/logs` (03), per IP.

**Selesai jika:** migrasi `careers_messages`; `bun run verify` hijau. Commit:
`feat(backend): karier, pesan kontak, lead, dan newsletter`.

---

## 3. Tahap 3 — Backend dashboard

Registry: `dashboard: ["read"]`. Ikuti `dashboard.service.ts` lama:

| Endpoint | Isi |
|---|---|
| GET `/api/admin/dashboard?period=` | Ringkasan penjualan per periode (semua bucket periode terisi walau kosong), 5 order terbaru, 5 produk terlaris + gambar varian pertama, stok menipis. Order `cancelled` tidak dihitung pendapatan |
| GET `/api/admin/dashboard/pending` | Daftar tugas tertunda (order perlu diproses, perlu dikirim, delivery overdue, stok habis, pesan belum dibaca, …) persis kategori lama |

Gunakan `Clock`. Nilai periode = `PeriodFilter.tsx` lama.

**Selesai jika:** `bun run verify` hijau (test bucket periode kosong terisi 0). Commit: `feat(backend): dashboard dan tugas tertunda`.

---

## 4. Tahap 4 — Webadmin Pages, Jobs, Applications, Messages, Newsletter

| Halaman | File lama | Catatan |
|---|---|---|
| `/pages*` | `pages/pages/*` (±25 file) | `usePagesApi.ts` lama → hook monorepo; `pagesMapper.ts`, `pagesApiMap.ts`, `landingTypes.ts`, `pagesSections.ts` disalin (fungsi murni). Upload memakai multipart `@file:` |
| `/jobs*` | `pages/jobs/*` + `hooks/useJobMasterOptions.ts` | |
| `/applications` | `pages/applications/ApplicationsList.tsx` | Tombol unduh CV memanggil `/admin/applicants/:id/cv` lewat adapter (blob) |
| `/messages*` | `pages/messages/*` | `ReplyComposer` hanya menandai replied (sama dengan lama). Tombol lampiran → `/attachment` |
| `/newsletter` | **tidak ada di lama** (lama: placeholder dikomentari) | Bangun dengan komponen lama: `PageHeader`, `StatTile`, Mantine `Tabs` + `Table` dengan gaya persis `ApplicationsList.tsx` (pakai file itu sebagai template). Tab "Subscribers" (email, source, tanggal, hapus) dan "Catalogue Requests" (nama, email, telepon, negara, industri, consent, tanggal, hapus). Teks bahasa Inggris. Tidak ada baseline parity; owner meninjau manual |

**Selesai jika:** `bun run verify` hijau; parity untuk semua halaman yang punya padanan lama (isi, kosong,
modal editor tiap section CMS); e2e: `pages.spec.ts` (ubah hero + upload gambar), `jobs.spec.ts`
(buat lowongan, slug duplikat gagal), `applications.spec.ts`, `messages.spec.ts` (tandai dibaca, bintang,
hapus), `newsletter.spec.ts` (daftar tampil, hapus). Commit:
`feat(webadmin): pages, jobs, applications, messages, dan newsletter`.

---

## 5. Tahap 5 — Webadmin Dashboard, Users & Roles, Settings, akun

1. `/`: salin `pages/Dashboard.tsx` + `pages/dashboard/*` (`SalesOverviewCard` memakai `@mantine/charts`,
   `TopProductsCard`, `RecentOrdersCard`, `PendingTasksCard`, `QuickActionsCard`, `PeriodFilter`,
   `dashboardData.ts` — hapus data dummy, pakai hook). `/pending-tasks`: `PendingTasksPage.tsx`.
   Admin tanpa `dashboard.read` melihat `pages/Home.tsx` lama (sapaan).
2. `/settings/users`: salin `pages/settings/users/*` (tab Users = administrator, tab Roles + `PermissionMatrix`).
   Hapus halaman 07 `AdministratorsPage`, `RolesPage`; route lama 07 me-redirect ke tab yang sesuai.
   `PermissionMatrix` mengelompokkan kode per modul dari `PERMISSION_REGISTRY` (modul baru 11–16 otomatis tampil).
3. Settings placeholder: route ke `PlaceholderPage` dengan title persis lama ("General Settings",
   "Payment Settings", "Integrations", "Shipping & Returns").
4. `/account/password` (ada di 07, tidak ada di lama): tata ulang memakai `PageHeader` + `Paper`/`TextInput`
   dengan gaya `UserFormModal.tsx` lama; teks bahasa Inggris. Tanpa parity.
5. Hapus tipe `FuturePermission` dari `nav-items.ts` (10 §2.3): semua permission sekarang terdaftar.

**Selesai jika:** `bun run verify` hijau; `bun run test:e2e` seluruh webadmin hijau (rbac/auth/logging
disesuaikan ke route baru); `bun run parity` seluruh webadmin hijau. Perbarui status 16 di README. Commit:
`feat(webadmin): dashboard, users & roles, dan settings identik backpanel`.

## 6. Checklist pengujian manual

- [ ] Ubah hero beranda di `/pages`, publish → `GET /api/pages?page=home` mengembalikan URL gambar baru.
- [ ] CV pelamar tidak bisa diunduh tanpa login admin (401) atau tanpa `applicant.read` (403).
- [ ] Dashboard periode tanpa order menampilkan grafik nol, bukan error.

## 7. Di Luar Scope (JANGAN dikerjakan)

- Halaman storefront CMS, karier, kontak, lead, newsletter (17).
- Mengirim email balasan pesan / email newsletter.
- Isi nyata halaman Settings (09 usulan 19).
