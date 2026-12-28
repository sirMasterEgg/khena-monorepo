# 28 — Hapus Sistem Revalidate: Storefront Selalu Mengambil Data Terbaru

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **27**.
- Instruksi ini **membatalkan** [27 tahap 2 dan 3](27-akses-cache-form-dan-teks.md) (endpoint revalidasi dan
  pemicunya di backend) serta aturan `revalidate`/`tags` di [17 tahap 1 langkah 4](17-webclient-identik.md).
  Bagian lain dari 17 dan 27 tetap berlaku.
- Pola yang dipakai ulang: transport server `serverHttp` (17), helper e2e `apps/webclient/e2e/helpers/admin.ts`.
- Sebelum tahap 1, baca `apps/webclient/AGENTS.md` dan
  `apps/webclient/node_modules/next/dist/docs/app/guides/caching-without-cache-components.md`
  (bagian `dynamic`).
- Keputusan owner: **K60, K61** ([00 §13.5](00-aturan-global.md#135-keputusan-tambahan-2026-12-28-berlaku-untuk-instruksi-28)).
  K53 tidak berlaku lagi.

## 0. Ringkasan

Masalah: data storefront sering basi. Sekarang ada tiga lapis cache yang bisa menahan data lama:

| Lapis | Sekarang | Setelah instruksi ini |
|---|---|---|
| Cache fetch di server Next | `revalidate` 60/300 detik + `tags` | `cache: "no-store"` |
| HTML statis hasil `next build` (`/`, `/about`, `/categories`, `/contact`, …) | Dibuat saat build, diperbarui tiap 1–5 menit. Kalau backend mati saat build, menu dan landing kosong ikut tersimpan | Semua halaman dirender per request (`force-dynamic`) |
| Client Cache browser untuk halaman statis | 5 menit | 0 detik, otomatis karena halaman tidak statis lagi |

```mermaid
flowchart LR
  subgraph Sebelum
    A1[Admin simpan] --> B1[Backend] -- "POST /api/revalidate + secret" --> C1[Webclient buang cache]
  end
  subgraph Sesudah
    P[Pembeli buka halaman] --> W[Webclient] -- "fetch no-store" --> B2[Backend]
  end
```

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K60:** seluruh sistem revalidate dihapus di webclient **dan** backend: endpoint, secret, tag, port, adapter, env.
- **K61:** storefront **tanpa cache data**. Konsekuensinya diterima: beban backend naik, dan saat backend mati tidak
  ada data cadangan. **Jangan** menambah pengganti (`"use cache"`, `unstable_cache`, `cacheLife`, `revalidate`,
  `staleTimes`, ISR, cache di memori).

### Fakta yang sudah diverifikasi (2026-12-28, Next 16.5.1, jangan diulang)

- `no-store` saja sudah membuat semua halaman dinamis, tetapi build tetap mencoba merender halaman dan mencetak
  error `[navigation] gagal memuat …` yang menyesatkan. Dengan `force-dynamic` di root layout, build bersih dan
  tidak menghubungi backend.
- Fetch GET yang sama dalam satu render tetap digabung React: `generateMetadata` dan halaman `/product/[sku]`
  menghasilkan **satu** request detail produk. Tidak perlu `React.cache`.
- Saat backend mati: `/`, `/about`, `/shop`, `/collections`, `/categories`, `/info/faq` tetap HTTP 200 (tampilan
  fallback yang sudah ada); `/product/<sku>` HTTP 500 (`error.tsx`). Ini perilaku yang diterima (K61).
- Endpoint katalog/CMS publik di backend tidak memakai rate limiter, jadi request dari satu IP webclient aman.

### Asumsi (konfirmasi ke owner kalau ragu)

- Navbar dan footer ada di root layout, sehingga isi mega menu baru diperbarui saat halaman dimuat ulang (refresh),
  bukan saat berpindah halaman lewat tautan. Ini perilaku Next dan tidak diubah.
- `staleTime: 30_000` TanStack Query di `query-provider.tsx` **tidak diubah**: itu state browser, bukan sistem
  revalidate.

---

## 1. Tahap 1 — Webclient: tanpa cache, tanpa endpoint revalidate

1. **`src/infrastructure/http/server-fetch.ts`**
   - `ServerFetchOptions` hanya menyisakan `query`. Hapus `revalidateSeconds`, `tags`, dan
     `DEFAULT_REVALIDATE_SECONDS`.
   - Ganti percabangan `env.parityMode ? … : { next: … }` di `fetch` menjadi satu opsi untuk semua mode:

     ```ts
     response = await fetch(buildUrl(path, options?.query), {
       headers: { Accept: "application/json", ...parity },
       // Data storefront tidak pernah di-cache (K61): perubahan admin tampil pada refresh berikutnya.
       cache: "no-store",
     });
     ```

   - `parityHeaders()` **tetap ada** (harness parity masih memakainya).
   - Perbaiki komentar di atas `serverGetData` yang menyebut `revalidate`.
2. **Repositori** `src/infrastructure/repositories/http-info.repositories.ts`,
   `http-navigation.repository.ts`, `http-storefront.repositories.ts`:
   - Hapus semua properti `revalidateSeconds` dan `tags`, semua konstanta `*REVALIDATE_SECONDS`, dan komentar yang
     hanya menjelaskan masa cache.
   - Kalau objek opsi menjadi kosong, hapus argumennya: `this.http.getList<…>("/categories/product-counts")`.
   - `query`, `try/catch`, fallback, dan mapper **tidak diubah**.
3. **`src/app/layout.tsx`**: tambahkan sebelum `export const metadata`:

   ```ts
   // Semua halaman dirender per request (K61). Tanpa ini halaman dibuat statis saat build dan datanya basi.
   export const dynamic = "force-dynamic";
   ```

   Cukup di root layout; jangan diulang di tiap `page.tsx`.
4. **Hapus endpoint dan secret:**
   - Folder `src/app/api/` (isinya hanya `revalidate/route.ts`; kalau ada file lain, berhenti dan tanya).
   - `src/container.server.ts`: `revalidateSecret` beserta komentarnya.
   - `src/infrastructure/config/env.ts`: `MIN_REVALIDATE_SECRET_LENGTH`, fungsi `revalidateSecret`, dan propertinya
     di `env`. Validasi WhatsApp (K47) dan `parityMode` tetap.
   - `.env.example`: blok `REVALIDATE_SECRET` beserta komentarnya.
   - `turbo.json` (root): baris `"env": ["REVALIDATE_SECRET"],` di task `build`.
5. **Komentar yang sudah tidak benar:**
   - `next.config.ts`: dua baris komentar "Storefront memakai model caching lama …". Komentar dan opsi
     `images: { unoptimized: true }` tetap.
   - `src/app/info/[slug]/page.tsx`: komentar "Caching konten CMS ditangani `revalidateSeconds` …".
6. **`playwright.config.ts`:**
   - Hapus konstanta `REVALIDATE_SECRET`, `process.env.E2E_REVALIDATE_SECRET`, env `STOREFRONT_REVALIDATE_URL` dan
     `STOREFRONT_REVALIDATE_SECRET` di server backend, serta env `REVALIDATE_SECRET` di server webclient.
   - Command webclient menjadi `` `bunx next dev --port ${APP_PORT}` `` (tanpa `rm -rf … fetch-cache`); hapus
     komentar tentang cache fetch, pertahankan komentar "`next dev` tidak bisa berjalan ganda …".
7. **E2E:**
   - Hapus `e2e/revalidate.spec.ts`. Buat `e2e/storefront-fresh.spec.ts` sebagai gantinya:

     ```ts
     import { expect, test } from "@playwright/test";
     import { adminDelete, adminPatch, adminPost } from "./helpers/admin";

     // Storefront tanpa cache data (K61): perubahan admin tampil pada pemuatan halaman berikutnya.
     test("perubahan koleksi di admin langsung tampil di storefront", async ({ page, request }) => {
       const name = `E2E Koleksi ${Date.now()}`;
       const id = await adminPost(request, "/admin/collections", {
         name,
         status: "published",
         variantIds: [],
       });
       await page.goto("/collections");
       await expect(page.getByText(name, { exact: true }).first()).toBeVisible();

       const renamed = `${name} Baru`;
       await adminPatch(request, `/admin/collections/${id}`, { name: renamed });
       // Satu kali muat, tanpa `toPass`: percobaan ulang akan menyembunyikan cache yang tersisa.
       await page.goto("/collections");
       await expect(page.getByText(renamed, { exact: true }).first()).toBeVisible();
       await expect(page.getByText(name, { exact: true })).toHaveCount(0);

       await adminDelete(request, `/admin/collections/${id}`);
     });

     test("endpoint revalidate sudah tidak ada", async ({ request }) => {
       const response = await request.post("/api/revalidate", { data: { tags: ["products"] } });
       expect(response.status()).toBe(404);
     });
     ```

   - `e2e/landing.spec.ts`: hapus `setExtraHTTPHeaders({ "cache-control": "no-cache" })` beserta komentar "Lewati
     cache fetch …". Kalau setelah itu test gagal karena data lama, berarti masih ada cache: cari penyebabnya, jangan
     kembalikan header.
8. **`README.md` webclient:** kalimat model caching (baris awal), baris tabel `REVALIDATE_SECRET`, dan bagian "Alur
   data" (`fetch` dengan `revalidate` 5 menit + kalimat mode parity) diganti: semua fetch server memakai `no-store` dan
   semua halaman dinamis (K61). Kalimat di "Parity visual" tentang `next dev` **website lama** tetap.

**Selesai jika:**

- `bun run check` lalu `bun run verify` hijau; e2e webclient hijau.
- Build webclient dengan env produksi (nomor WhatsApp valid, **tanpa** `REVALIDATE_SECRET`) sukses, dan tabel route
  menandai **semua** route halaman `ƒ (Dynamic)`: tidak ada `○`, tidak ada kolom `Revalidate`, tidak ada
  `/api/revalidate`.
- `git grep -nE "revalidat|REVALIDATE" -- apps/webclient turbo.json` hanya menampilkan `e2e/storefront-fresh.spec.ts`.
  (`reValidateMode` di `checkout-flow.tsx` adalah opsi `react-hook-form`,
  bukan cache: **jangan disentuh**.)

Commit: `refactor(webclient): hapus revalidate dan ambil data storefront tanpa cache`.

---

## 2. Tahap 2 — Backend: hapus pemicu revalidasi

1. Hapus file/folder:
   - `src/application/storefront/` (`revalidate-after-writes.ts` + test)
   - `src/application/ports/storefront-cache.port.ts`
   - `src/infrastructure/storefront/` (`http-storefront-cache.ts` + test, `noop-storefront-cache.ts`)
   - `tests/fakes/fake-storefront-cache.ts`
2. `src/container.ts`: hapus tiga import terkait dan blok `const storefrontCache = …` sampai
   `revalidateStorefrontAfterWrites(useCases, storefrontCache);`. Objek `useCases` dan use case di dalamnya
   **tidak diubah**: pembungkusnya dipasang dari luar, jadi tidak ada use case yang perlu diedit.
3. `src/infrastructure/config/env.ts`: hapus properti `storefrontCache` di `AppConfig`, fungsi
   `storefrontCacheConfig`, pemanggilannya, dan propertinya di nilai kembali. `MIN_SECRET_LENGTH` **tetap** (dipakai
   secret auth).
4. `src/infrastructure/config/env.test.ts`: hapus dua key `STOREFRONT_REVALIDATE_*` di `BASE_ENV` dan
   `describe("loadConfig revalidasi storefront")`.
5. `.env.example` dan `.env.test`: hapus blok "Cache storefront (K53)".

**Selesai jika:** `bun run check` lalu `bun run verify` hijau (docker menyala; test PostgreSQL gagal tanpa docker);
e2e webadmin + webclient hijau;
`git grep -niE "revalidat|storefront-?cache" -- apps/backend` kosong. Commit:
`refactor(backend): hapus pemicu revalidasi storefront`.

---

## 3. Tahap 3 — Konfigurasi deploy, dokumentasi, verifikasi akhir

1. `render.yaml`:
   - `khena-backend`: hapus komentar "Revalidasi cache storefront (K53)" serta key `STOREFRONT_REVALIDATE_URL` dan
     `STOREFRONT_REVALIDATE_SECRET`.
   - `khena-webclient`: hapus key `REVALIDATE_SECRET` beserta blok `fromService`-nya.
   - Hapus ketiganya **dalam commit yang sama**: `fromService` yang menunjuk env yang sudah dihapus membuat blueprint
     tidak valid.
2. [`docs/deploy-render.md`](../deploy-render.md):
   - Tahap 4 langkah 2: hapus kalimat tentang `STOREFRONT_REVALIDATE_SECRET` dan `REVALIDATE_SECRET`; daftar secret
     auth yang dibuat otomatis tetap.
   - Hapus baris `STOREFRONT_REVALIDATE_URL` di tabel env Tahap 4 dan Tahap 6.
   - Smoke test 5.2 baris 5: hasil menjadi `Produk dari langkah 4 langsung muncul (storefront tanpa cache, K61)`.
   - Tahap 7: tambah butir **[OWNER]**: kalau layanan Render sudah pernah dibuat, hapus manual
     `STOREFRONT_REVALIDATE_URL`, `STOREFRONT_REVALIDATE_SECRET` (backend), dan `REVALIDATE_SECRET` (webclient) di tab
     Environment kalau masih ada. Env sisa tidak dibaca aplikasi, jadi tidak mengganggu.
3. Jalankan `bun run parity` penuh. Tampilan tidak boleh berubah (mode parity sejak dulu memakai `no-store`), jadi
   **jangan** menambah divergensi atau memperbarui baseline. Setelah selesai:
   `git restore tools/visual-parity/__screenshots__`.
4. Kerjakan checklist §4, lalu ubah status 28 di [README](README.md).

**Selesai jika:** `bun run verify` hijau; seluruh e2e dan parity hijau;
`git grep -nE "REVALIDATE_(URL|SECRET)" -- . ':!docs/instruksi'` hanya menampilkan butir [OWNER] di
`docs/deploy-render.md`. Commit: `chore(root): hapus env revalidate dari blueprint dan docs deploy`.

## 4. Checklist pengujian manual

Pakai build production (`next build` + `next start`), bukan `next dev`: halaman statis dan Client Cache hanya ada di
production.

- [ ] Ubah nama/harga produk di admin → `/shop` dan `/product/<sku>` berubah pada refresh pertama.
- [ ] Ubah nama koleksi → `/collections` dan menu COLLECTION di navbar `/about` berubah pada refresh pertama.
- [ ] Ubah hero landing dan satu FAQ di CMS → `/` dan `/info/faq` berubah pada refresh pertama.
- [ ] Beli produk sampai stok habis lewat checkout → PDP menampilkan Sold Out pada refresh pertama (dulu menunggu cache).
- [ ] Matikan backend → `/` dan `/shop` tetap terbuka dengan tampilan fallback; nyalakan lagi → data kembali pada
      refresh pertama.
- [ ] Simpan produk di admin → log backend tidak memuat `storefront.revalidate_failed` maupun
      `storefront.revalidate_disabled`.

## 5. Di Luar Scope (JANGAN dikerjakan)

- Cache pengganti dalam bentuk apa pun, termasuk CDN, Redis, dan header `Cache-Control` di API publik (K61).
- Mengubah `staleTime` TanStack Query, perilaku navigasi navbar, atau tampilan halaman.
- Optimasi query/index backend. Kalau halaman terasa lambat, catat angkanya dan tanya owner.
- `tools/visual-parity/**`: penyebutan `revalidate` di sana menyangkut website **lama**.
- Isi instruksi lama (17, 27) selain catatan pembatalan yang sudah ada.
