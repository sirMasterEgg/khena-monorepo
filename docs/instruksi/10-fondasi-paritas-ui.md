# 10 — Fondasi Paritas UI (Repo Lama, Screenshot Banding, Shell Webadmin)

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**
> (format di [README](README.md#cara-bertanya-ke-owner)).

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **07** dan **08**.
- Pola yang dipakai ulang: layer webadmin [07 §0](07-webadmin.md#0-ringkasan), pola modul
  [07 §3.1](07-webadmin.md#31-pola-per-modul-wajib-diikuti-semua-modul), e2e [07 §7](07-webadmin.md#7-tahap-7--e2e-playwright).
- Referensi lama: `../khena-backpanel/src/app.tsx`, `src/components/`, `src/router.tsx`, `src/pages/SignIn.tsx`,
  `src/pages/PlaceholderPage.tsx`.
- Keputusan owner yang berlaku: **K18–K29** ([00 §13.1](00-aturan-global.md#131-keputusan-tambahan-2026-12-10-berlaku-untuk-instruksi-1017)).
  Baca semuanya sebelum mulai. Yang paling sering dipakai di seri ini:
  - K18: tampilan identik 100% dengan project lama.
  - K19: teks UI bahasa Inggris persis lama.
  - K20: kode presentation lama boleh disalin; data/API ditulis ulang.

## 0. Ringkasan

Instruksi 10 **tidak** menambah fitur bisnis. Isinya alat dan fondasi yang dipakai 11–17:

| Tahap | Hasil |
|---|---|
| 1 | Repo lama tersedia sebagai folder saudara + harness `tools/visual-parity` (mock API + Playwright) + perintah `bun run parity` |
| 2 | Shell webadmin identik backpanel: tema, font, `AppLayout` (sidebar + header), `PageHeader`, `StatTile`, `StatusBadge`, notifikasi, halaman Sign In, placeholder, 404 |
| 3 | E2E webadmin disesuaikan dengan teks baru + skenario parity pertama (Sign In dan shell) |

### Cara kerja "identik 100%" di seri 10–17

Untuk **setiap** halaman lama yang dibangun ulang:

1. **Salin** file presentation lama (komponen halaman, modal, schema zod form, `format.ts`, CSS) ke lokasi
   baru yang ditentukan instruksi. Pertahankan JSX, props Mantine, kelas Tailwind, teks, ikon, dan urutan elemen.
2. **Ganti hanya bagian data**:
   - `import { listX } from "@/api/x"` + `useQuery(...)` di halaman → hook di `presentation/hooks/<modul>.ts`
     yang memanggil use case (`application/<modul>/*`) → port → adapter HTTP (`infrastructure/repositories/http-*.repository.ts`).
   - Tipe dari `@/api/*` lama → DTO `@khena/shared`. Kalau nama field DTO berbeda dengan tipe lama,
     **petakan di adapter atau di hook** (`toViewModel`), jangan ubah JSX.
   - `useAuthStore`/`usePermissions` lama → `session.store.ts` + `can()` monorepo.
   - `notify` lama → `presentation/lib/notify.ts` (isi disalin dari lama).
3. **Jangan** "merapikan" tampilan: jarak, warna, ukuran font, teks, dan placeholder input harus sama.
4. Data yang di UI lama **hardcode/dummy** diganti data backend tanpa mengubah tampilan (K22).
5. Jalankan `bun run parity -- --grep "<nama halaman>"` dan pastikan lulus.

Kalau sebuah komponen lama memakai paket yang belum ada di app baru, pasang **hanya** paket yang disebut
instruksi (K28). Paket lain → berhenti dan tanya.

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- Harness memakai **mock API** berbasis fixture JSON untuk app lama **dan** app baru, sehingga data di kedua
  screenshot dijamin sama. Backend sungguhan tidak dipakai di parity (backend tetap dites lewat unit test
  dan e2e).
- Perbandingan memakai `toHaveScreenshot` bawaan Playwright (tanpa paket tambahan). Screenshot app lama
  menjadi **baseline**, screenshot app baru dibandingkan ke baseline itu.
- Toleransi default: `maxDiffPixelRatio: 0.01` (1% piksel). Menaikkan toleransi satu halaman **wajib**
  disetujui owner.

### Asumsi (konfirmasi ke owner kalau ragu)

- Folder repo lama boleh di-clone di luar monorepo (`../khena-*`) dan **tidak** di-commit ke monorepo.
- Font Google (DM Sans, Cormorant Garamond) bisa diunduh saat dev. Kalau jaringan memblokir, berhenti dan tanya.

---

## 1. Tahap 1 — Repo lama dan harness screenshot banding

### 1.1 Siapkan repo lama

Dari folder **induk** monorepo (folder yang berisi `khena-monorepo/`):

```bash
git clone https://github.com/sirMasterEgg/khena-backend
```

```bash
git clone https://github.com/sirMasterEgg/khena-backpanel
```

```bash
git clone https://github.com/sirMasterEgg/khena-website
```

Kalau folder sudah ada, cukup `git -C ../khena-backpanel pull` (jangan menghapus perubahan lokal owner).
Lalu install dependency app lama **di foldernya masing-masing** (pakai `bun`):

```bash
bun install --cwd ../khena-backpanel
```

```bash
bun install --cwd ../khena-website
```

Jangan mengubah kode di repo lama. Satu-satunya pengecualian: file `.env.local` yang dibuat harness (1.4).

### 1.2 Struktur `tools/visual-parity/`

Buat workspace baru (tambahkan `"tools/*"` ke `workspaces` di `package.json` root):

```
tools/visual-parity/
├── package.json              name "@khena/visual-parity", private, scripts: { "test": "playwright test" }
├── playwright.config.ts
├── mock-api.ts               server Bun: melayani fixture JSON
├── fixtures/
│   ├── old/                  respons dalam format backend LAMA, satu file per halaman/skenario
│   │   └── _common.json      respons yang dipakai semua halaman (auth, me)
│   └── new/                  respons dalam format backend MONOREPO (envelope 00 §4)
│       └── _common.json
├── assets/                   gambar dummy (PNG polos) yang dirujuk fixture, mis. sofa-1.png
├── specs/
│   ├── webadmin/*.parity.ts
│   └── webclient/*.parity.ts
├── helpers/
│   ├── apps.ts               URL & port app lama/baru
│   └── stabilize.ts          bekukan waktu, matikan animasi, tunggu font
└── __screenshots__/          baseline (DI-COMMIT)
```

Tambahkan `tools/visual-parity/test-results/` dan `tools/visual-parity/playwright-report/` ke `.gitignore`.
Pastikan `bun run arch` tidak memeriksa folder `tools/` (kalau ikut terperiksa, tambahkan pengecualian
di `scripts/check-architecture.ts` dan sebutkan di pesan commit).

### 1.3 Format fixture dan `mock-api.ts`

Satu file fixture = objek dengan key `"<METHOD> <path>"` (path **tanpa** query string, termasuk prefix `/api`)
dan value respons:

```json
{
  "GET /api/admin/categories": { "status": 200, "body": { "data": [], "meta": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 } } },
  "GET /api/admin/categories/:id": { "status": 200, "body": { "data": { "id": "c1" } } },
  "POST /api/admin/auth/refresh": { "status": 200, "body": { "data": { "accessToken": "parity" } } }
}
```

Aturan `mock-api.ts` (tulis lengkap, ±120 baris):

| Hal | Aturan |
|---|---|
| Menjalankan | `bun tools/visual-parity/mock-api.ts --port <n> --set <old\|new>` |
| Pemilihan fixture | Header request `x-parity-scenario: <nama>` atau cookie `parity_scenario=<nama>` (cookie dipakai karena fetch server-side Next.js tidak bisa diberi header oleh Playwright). Muat `fixtures/<set>/_common.json` lalu timpa dengan `fixtures/<set>/<nama>.json` |
| Pencocokan path | Persis dulu; kalau tidak ada, cocokkan pola `:param` per segmen |
| Tidak cocok | `404` dengan body `{ "error": { "code": "NOT_FOUND", "message": "parity fixture missing: <METHOD> <path>" } }` **dan** tulis baris ke stderr, supaya fixture yang kurang langsung ketahuan |
| Gambar | `GET /assets/<file>` melayani `tools/visual-parity/assets/<file>` |
| CORS | Balas `Access-Control-Allow-Origin: <origin request>`, `Access-Control-Allow-Credentials: true`, izinkan semua header/method; `OPTIONS` → 204 |
| Delay | Tidak ada delay buatan |

Skenario aktif disetel helper sebelum `page.goto`:

```ts
// helpers/stabilize.ts (potongan)
export async function useScenario(page: Page, app: AppUrls, scenario: string) {
  await page.context().addCookies([
    { name: "parity_scenario", value: scenario, url: app.apiOrigin },
    { name: "parity_scenario", value: scenario, url: app.appOrigin },
  ]);
  await page.setExtraHTTPHeaders({ "x-parity-scenario": scenario });
}
```

Untuk app Next.js (webclient), `server-fetch` membaca cookie `parity_scenario` dari request masuk dan
meneruskannya sebagai header `x-parity-scenario` **hanya kalau** env `PARITY_MODE=1`. Penambahan kecil itu
dikerjakan di instruksi 17 (app lama tidak boleh diubah, jadi untuk website lama gunakan satu skenario per
proses server: jalankan website lama dengan env `PARITY_DEFAULT_SCENARIO` yang dibaca `mock-api.ts` sebagai
skenario default bila header/cookie tidak ada).

### 1.4 App, port, dan `playwright.config.ts`

| App | Perintah (dijalankan `webServer` Playwright) | Port | API base |
|---|---|---|---|
| mock lama | `bun mock-api.ts --port 5998 --set old` | 5998 | - |
| mock baru | `bun mock-api.ts --port 5999 --set new` | 5999 | - |
| aset gambar | `bun mock-api.ts --port 9000 --assets-only` | 9000 | - |
| backpanel lama | `bunx vite --port 5273 --strictPort` di `../../../khena-backpanel` dengan env `VITE_API_BASE_URL=http://localhost:5998/api` | 5273 | 5998 |
| webadmin baru | `bunx vite --port 5373 --strictPort` di `../../apps/webadmin` dengan env `VITE_API_BASE_URL=http://localhost:5999` | 5373 | 5999 |
| website lama | `bunx next dev --port 3100` di `../../../khena-website` dengan env `NEXT_PUBLIC_API_BASE_URL=http://localhost:5998/api` | 3100 | 5998 |
| webclient baru | `bunx next dev --port 3200` di `../../apps/webclient` dengan env `NEXT_PUBLIC_API_BASE_URL=http://localhost:5999`, `PARITY_MODE=1`, plus env wajib lain dari `.env.test` | 3200 | 5999 |

Catatan:

- Base URL backpanel lama **sudah** berisi `/api` (lihat `../khena-backpanel/src/api/client.ts`), sedangkan
  webadmin baru menambahkan `/api` sendiri.
- `next.config.ts` website lama hanya mengizinkan gambar `next/image` dari `http://localhost:9000/**`, dan
  `RemoteImage` lama jatuh ke placeholder kalau gambar gagal. Karena itu `mock-api.ts` **juga** melayani
  aset di port **9000** (server ketiga: `bun mock-api.ts --port 9000 --assets-only`), dan **semua** URL
  gambar di fixture (lama dan baru, admin dan website) ditulis `http://localhost:9000/assets/<file>`.
  Port 9000 tidak dipakai MinIO monorepo (MinIO di 9010). Webclient baru menyalin `images.remotePatterns`
  yang sama di instruksi 17.

Konfigurasi inti:

```ts
// tools/visual-parity/playwright.config.ts (inti)
export default defineConfig({
  testDir: "./specs",
  testMatch: "**/*.parity.ts",
  workers: 1,
  snapshotPathTemplate: "{testDir}/../__screenshots__/{testFileName}/{arg}{ext}", // TANPA {projectName}
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled", caret: "hide" } },
  use: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: "en-US", timezoneId: "Asia/Jakarta" },
  projects: [
    { name: "old", use: { parityTarget: "old" } }, // menulis baseline
    { name: "new", use: { parityTarget: "new" }, dependencies: ["old"] },
  ],
  webServer: [/* 7 baris dari tabel di atas */],
});
```

`parityTarget` adalah fixture Playwright custom (`test.extend`) yang menyediakan `app: AppUrls` sesuai target.
Setiap spec ditulis **sekali** dan dijalankan untuk kedua target:

```ts
// specs/webadmin/sign-in.parity.ts
test("sign in", async ({ page, app }) => {
  await useScenario(page, app, "sign-in");
  await page.goto(app.webadmin("/sign-in")); // app.webadmin() menerjemahkan route lama → baru bila beda
  await stabilize(page);
  await expect(page).toHaveScreenshot("sign-in.png", { fullPage: true });
});
```

Script root:

| Script | Isi |
|---|---|
| `parity` | `bun run --cwd tools/visual-parity test --project=old --update-snapshots && bun run --cwd tools/visual-parity test --project=new` |

Arti: setiap kali parity dijalankan, baseline dibuat ulang dari app lama, lalu app baru dibandingkan.
Baseline tetap di-commit supaya owner bisa melihat hasilnya di review.

`stabilize(page)`: `page.clock.setFixedTime(new Date("2026-12-01T03:00:00Z"))` **sebelum** `goto`
(panggil di `useScenario`), `page.addStyleTag` yang mematikan `transition`/`animation`, tunggu
`document.fonts.ready`, tunggu `networkidle`.

### 1.5 Pemetaan route lama → baru

Simpan di `helpers/apps.ts` sebagai tabel. Isi awal (instruksi berikutnya menambah baris):

| Lama (backpanel) | Baru (webadmin) |
|---|---|
| `/sign-in` | `/sign-in` (route `/login` diganti `/sign-in` di tahap 2) |
| semua route lain | sama persis dengan lama (route webadmin dipindah ke path lama di instruksi 12–16) |

**Selesai jika:** `bun install` di root sukses dan `bun.lock` ter-commit; `bun run --cwd tools/visual-parity test --project=old --update-snapshots --grep "sign in"` menghasilkan
`__screenshots__/sign-in.parity.ts/sign-in.png` yang menampilkan halaman Sign In backpanel lama dengan benar
(buka file PNG-nya dan periksa); request yang tidak punya fixture muncul di stderr mock; `bun run verify` hijau.
Spec `new` boleh masih gagal di tahap ini. Commit: `chore(root): harness screenshot banding visual-parity`.

---

## 2. Tahap 2 — Shell webadmin identik

### 2.1 Dependency

Pasang di `apps/webadmin` (K28): `@mantine/charts`, `recharts`. Versi mayor Mantine harus sama dengan
`@mantine/core` yang sudah ada.

### 2.2 Salin dari backpanel

| Sumber lama (`../khena-backpanel/src/`) | Tujuan baru (`apps/webadmin/src/`) | Adaptasi |
|---|---|---|
| `app.tsx` (tema `createTheme`, `fontFamily` DM Sans, `Modal.extend`) | `presentation/app/theme.ts` + dipakai di `presentation/app/providers.tsx` | Pertahankan `DatesProvider`, query client, dan logger monorepo. Locale `DatesProvider` menjadi `"en"`. Import `@mantine/charts/styles.css`. `ReactQueryDevtools` **tidak** dipasang |
| `index.html` (link font Google, `<title>`, favicon dari `public/`) | `apps/webadmin/index.html`, `apps/webadmin/public/` | Salin tag `<link>` font dan aset persis |
| `components/AppLayout.tsx` + `AppLayout.css` | `presentation/components/AppLayout.tsx` + `.css` | Menu dari `nav-items.ts` (2.3). Data admin dari `session.store`. Tombol logout memanggil hook logout yang sudah ada |
| `components/PageHeader.tsx`, `StatTile.tsx`, `StatusBadge.tsx`, `notify.ts`, `FilePreview.tsx` | `presentation/components/` dan `presentation/lib/notify.ts` | Ganti isi file baru yang sudah ada dengan versi lama. Sesuaikan pemakaian yang sudah ada (halaman 07) agar tetap typecheck; tampilan halaman 07 boleh berubah karena akan dirombak di 12–16 |
| `hooks/usePageTitle.ts`, `hooks/useFilterParams.ts` | `presentation/hooks/` | Salin apa adanya |
| `utils/format.ts`, `lib/validation.ts` | `presentation/lib/format.ts` (gabungkan), `presentation/lib/validation.ts` | Kalau fungsi bernama sama dengan versi 07 berbeda perilaku, versi **lama** yang menang untuk halaman hasil salinan; versi 07 dipertahankan dengan nama lain sampai halamannya dirombak |
| `pages/SignIn.tsx` + `signInSchema.ts` | `presentation/pages/login/SignInPage.tsx` + `sign-in-schema.ts` | Submit memanggil use case sign-in yang sudah ada (better-auth admin + CSRF). Pesan error memakai `error-message.ts` |
| `pages/PlaceholderPage.tsx` | `presentation/pages/placeholder/PlaceholderPage.tsx` | Salin apa adanya |
| `config/constants.ts`, `config/productOptions.ts` | `presentation/lib/constants.ts` | Konstanta tampilan saja |

`config/permissions.ts` lama (placeholder `currentUserRole`) **tidak** disalin: semua pengecekan
`canViewPrices`/`canRefund`/`canViewProfit` diganti `can("<permission>")` sesuai instruksi modulnya.

### 2.3 Navigasi (`presentation/components/nav-items.ts`)

Ganti isi dengan **semua** grup dan item dari `AppLayout.tsx` lama (label, ikon Tabler, urutan, grup).
Tambahkan `permissions` per item:

| Item lama | Route | Permission (salah satu) |
|---|---|---|
| Dashboard | `/` | `dashboard.read` (sebelum 16: tanpa permission) |
| Point of Sale | `/pos` | `pos.create` |
| Order Sales | `/order-sales` | `order.create` |
| Products | `/products` | `product.read` |
| Collections | `/collections` | `collection.read` |
| Categories | `/categories` | `category.read` |
| Jobs | `/jobs` | `job.read` |
| Applications | `/applications` | `applicant.read` |
| Pages | `/pages` | `page.read` |
| Media Library | `/media` | `media.read` |
| Color | `/color` | `color.read` |
| Orders | `/orders` | `order.read` |
| Deliveries | `/deliveries` | `delivery.read` |
| Customers | `/customers` | `customer.read` |
| Discounts | `/discounts` | `discount.read` |
| Stocks | `/stocks` | `stock.read` |
| Purchasing | `/purchasing` | `supplier.read`, `purchase_order.read` |
| Marketplaces | `/marketplaces` | `marketplace.read` |
| Contact Messages | `/messages` | `inquiry.read` |
| Newsletter | `/newsletter` | `newsletter.read` (lama: dikomentari; **tampilkan**, K25) |
| General / Payments / Integrations / Shipping & Returns | `/settings/...` | tanpa permission (placeholder, K22) |
| Users & Roles | `/settings/users` | `administrator.read`, `role.read` |

Permission yang belum ada di `PERMISSION_REGISTRY` ditambahkan oleh instruksi modulnya. Sampai saat itu,
`nav-items.ts` boleh menulis permission sebagai string bertipe `PermissionCode | FuturePermission` dengan
`FuturePermission` = union string literal di file yang sama; item dengan permission yang belum terdaftar
**tetap tampil** dan route-nya mengarah ke `PlaceholderPage` (title = label menu). Hapus tipe
`FuturePermission` di instruksi 16 tahap terakhir.

Badge "12" di menu Orders (hardcode lama) → jumlah order `pending` (K22): hook `usePendingOrderCount()`
memanggil `GET /api/admin/orders?status=pending&limit=1` dan memakai `meta.total`; badge disembunyikan bila 0
atau tanpa `order.read`.

### 2.4 Routing

- `/login` → `/sign-in` (route lama). `/login` me-redirect ke `/sign-in` supaya bookmark lama tidak rusak.
- Tambahkan route placeholder untuk semua item menu yang halamannya belum ada.
- Route 07 yang **berbeda** dengan route lama tetap hidup sampai dirombak: `/colors` (lama `/color`),
  `/settings/roles` & `/settings/administrators` (lama `/settings/users`). Instruksi 12/16 memindahkannya.
- Halaman 404 memakai `PlaceholderPage title="Halaman tidak ditemukan"` persis lama (teks Indonesia ini
  memang ada di backpanel lama, jangan diterjemahkan). Halaman 403 dibuat dengan gaya yang sama
  (`PlaceholderPage title="Forbidden"`).

**Selesai jika:** `bun run verify` hijau; `bun run parity -- --grep "sign in|shell"` lulus (spec di tahap 3
boleh ditulis lebih dulu); semua menu tampil sesuai permission seed Owner. Commit:
`feat(webadmin): tema, layout, navigasi, dan sign in identik backpanel`.

---

## 3. Tahap 3 — E2E dan parity awal

1. Perbarui `apps/webadmin/e2e/*` untuk teks/route baru (`/sign-in`, label tombol "Sign In", menu bahasa
   Inggris). Tambahkan `locale: "en-US"` di `playwright.config.ts` webadmin.
2. Tambah spec parity:
   - `specs/webadmin/sign-in.parity.ts`: halaman kosong, dan state error (fixture login 401) setelah submit.
   - `specs/webadmin/shell.parity.ts`: layout dengan sidebar terbuka dan tertutup (klik "Toggle sidebar"),
     konten = halaman placeholder `/settings/general`.
3. Fixture `old/_common.json` minimal: `POST /api/admin/auth/refresh`, `GET /api/admin/auth/me` (admin dengan
   semua permission lama dari `../khena-backend/src/auth/module-registry.ts`), `GET /api/admin/auth/csrf`.
   Fixture `new/_common.json`: `GET /api/admin/auth/me`, `GET /api/admin/auth/csrf`,
   `GET /api/admin/auth/get-session` (kalau dipakai gateway), `GET /api/admin/orders` (badge).
   Nama, email, dan avatar admin **sama** di kedua set.

**Selesai jika:** `bun run verify` hijau; `bun run test:e2e` hijau (butuh `bun run db:up`);
`bun run parity` hijau untuk spec sign-in dan shell. Perbarui status 10 di `docs/instruksi/README.md`.
Commit: `test(webadmin): e2e dan parity shell`.

---

## 4. Checklist pengujian manual

- [ ] Buka webadmin dan backpanel lama berdampingan (lama memakai mock: `bun tools/visual-parity/mock-api.ts --port 5998 --set old`). Font, warna sidebar, ikon, dan jarak sama.
- [ ] Toggle sidebar di kedua app: perilaku dan animasi sama.
- [ ] Admin tanpa `order.read` tidak melihat menu Orders maupun badge-nya.

## 5. Di Luar Scope (JANGAN dikerjakan)

- Merombak halaman modul (kategori, produk, order, role) → 12–16.
- Webclient → 17.
- Mengubah kode di repo lama.
- Menambah paket perbandingan gambar (pixelmatch, dll.): cukup `toHaveScreenshot`.
