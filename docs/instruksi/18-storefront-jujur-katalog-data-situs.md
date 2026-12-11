# 18 — Storefront Jujur, Data Situs, Katalog Dinamis, dan Divergensi Parity

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **17**.
- Pola yang dipakai ulang: harness parity [10 §1](10-fondasi-paritas-ui.md#1-tahap-1--repo-lama-dan-harness-screenshot-banding),
  CMS halaman + upload PDF section `assembly/manuals` [16 §1](16-cms-karier-pesan-dashboard.md#1-tahap-1--backend-cms-halaman),
  webadmin Pages [16 §4](16-cms-karier-pesan-dashboard.md#4-tahap-4--webadmin-pages-jobs-applications-messages-newsletter),
  halaman info/katalog webclient [17 §6](17-webclient-identik.md#6-tahap-6--halaman-info-kontak-showroom-karier-katalog),
  promo `free_shipping` [14 §2](14-customer-diskon.md#2-tahap-2--backend-diskon-dan-promo).
- Referensi lama: tidak ada fitur baru dari repo lama. Markup lama (`../khena-website`, `../khena-backpanel`)
  hanya dipakai harness parity sebagai pembanding.
- Keputusan owner: K18 (**direvisi K31**), K19, K22, K25, K28, **K31–K35** ([00 §13.3](00-aturan-global.md#133-keputusan-tambahan-2026-12-11-berlaku-untuk-instruksi-1822)).

## 0. Ringkasan

| Permintaan owner | Tahap | Hasil |
|---|---|---|
| Aturan "identik 100%" tidak boleh menghalangi perubahan yang diputuskan owner | 1 | Harness parity punya **divergensi** (patch app lama) dan **baseline regresi** (screenshot app baru) |
| Teks "complimentary delivery" dihapus, gratis ongkir hanya lewat kode promo | 2 | Bar progres di drawer keranjang hilang. Promo `free_shipping` (sudah ada di 14) dibuktikan dengan e2e |
| Teks "receive 10% off your first order" dihapus | 2 | Teks footer diganti |
| Waitlist ditunda | 2 | Tombol "Join the Waitlist" menjadi tombol nonaktif "Sold Out" |
| Checkout tidak punya ambil di toko | 2 | Teks "Pickup available at Indonesia Store" dihapus dari PDP |
| Alamat, telepon, email, dsb. di satu tempat | 3 | `apps/webclient/src/presentation/lib/site-info.ts` |
| Katalog menyesuaikan jumlah halaman dan ukuran PDF | 4–6 | PDF diupload lewat webadmin Pages (section baru `catalogue`); backend menghitung ukuran + jumlah halaman (`pdf-lib`); webclient membaca dari CMS |

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K31 (parity):** perubahan tampilan yang diputuskan owner dicatat di `tools/visual-parity/helpers/divergences.ts`
  dengan nomor keputusannya. Elemen yang **berubah/hilang** di app baru → app **lama** di-patch saat parity
  (teks diganti / elemen disembunyikan) supaya sisa halaman tetap dibanding ke app lama. Elemen yang **hanya
  ada di app baru** → disembunyikan di kedua app saat parity. Halaman yang **baru** atau berubah besar →
  spec `*.regression.ts` yang dibanding ke screenshot **app baru** yang di-commit.
- **K32:** janji yang tidak dijalankan sistem dihapus dari storefront. Gratis ongkir **hanya** lewat kode promo
  bertipe `free_shipping`.
- **K33:** waitlist ditunda (masuk 09). Produk habis menampilkan tombol nonaktif "Sold Out".
- **K34:** PDF katalog diupload lewat CMS (page `catalogue`, section `file`), maks 50 MB. Ukuran file dan jumlah
  halaman dihitung **backend** saat upload memakai paket `pdf-lib` (boleh dipasang, K28).
- **K35:** data kontak/identitas toko di webclient disimpan di **satu object** `SITE_INFO` (bukan env, bukan CMS).
  Nomor WhatsApp tetap di env `NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER` karena berbeda per environment.

### Asumsi (konfirmasi ke owner kalau ragu)

- File PDF katalog boleh diakses publik lewat URL storage (sama seperti PDF assembly manual). Form lead tetap
  menjadi "gerbang" di UI saja, sama dengan perilaku sebelumnya.
- Teks pengganti footer: **"Join our list for early access to new pieces."**

---

## 1. Tahap 1 — Harness parity: divergensi dan baseline regresi

Tahap ini **hanya** mengubah `tools/visual-parity/` dan `package.json` root. Belum ada divergensi yang
didaftarkan; daftar diisi tahap berikutnya.

### 1.1 `tools/visual-parity/helpers/divergences.ts` (baru)

Salin kerangka ini (sesuaikan hanya kalau lint/typecheck meminta):

```ts
import type { Page } from "@playwright/test";
import type { ParityTarget } from "./apps";

/**
 * Perbedaan tampilan app baru vs app lama yang DISETUJUI owner (K31). Setiap entri wajib menyebut
 * nomor keputusan owner. Jangan menambah entri tanpa keputusan owner.
 */
export type OldAppPatch =
  /** Ganti teks node yang isinya (setelah trim) persis `text`. */
  | { decision: string; scope: string; kind: "replace"; text: string; with: string }
  /** Sembunyikan `closest(selector)` dari node teks yang memuat `contains`. */
  | { decision: string; scope: string; kind: "hide"; contains: string; closest: string }
  /** CSS tambahan khusus app lama. */
  | { decision: string; kind: "css"; css: string };

/** Diterapkan ke app LAMA saja, sebelum script halaman berjalan, dan diulang setiap DOM berubah. */
export const OLD_APP_PATCHES: OldAppPatch[] = [];

/** Elemen yang HANYA ada di app baru: disembunyikan di kedua target supaya sisa halaman tetap dibanding. */
export const NEW_ONLY_SELECTORS: { decision: string; selector: string }[] = [
  // Pindahan dari stabilize.ts (keputusan owner instruksi 16): menu ini tidak ada di backpanel lama.
  { decision: "16", selector: 'a[href="/jobs/references"]' },
];

export const NEW_ONLY_CSS = `${NEW_ONLY_SELECTORS.map((s) => s.selector).join(",")}{display:none!important}`;

/** Panggil SEBELUM page.goto. */
export async function applyDivergences(page: Page, target: ParityTarget): Promise<void> {
  if (target === "old") await page.addInitScript(patchOldApp, OLD_APP_PATCHES);
}

/** Berjalan di browser app lama. Hanya mengubah teks atau `style.display`, tidak menghapus node (aman untuk React). */
function patchOldApp(patches: OldAppPatch[]): void {
  const run = () => {
    for (const p of patches) {
      if (p.kind === "css") continue;
      for (const root of document.querySelectorAll(p.scope)) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const value = node.nodeValue ?? "";
          if (p.kind === "replace" && value.trim() === p.text) {
            node.nodeValue = value.replace(p.text, p.with);
          } else if (p.kind === "hide" && value.includes(p.contains)) {
            const el = node.parentElement?.closest(p.closest);
            if (el instanceof HTMLElement) el.style.setProperty("display", "none", "important");
          }
        }
      }
    }
  };
  const start = () => {
    const css = patches.flatMap((p) => (p.kind === "css" ? [p.css] : [])).join("\n");
    if (css) {
      const style = document.createElement("style");
      style.textContent = css;
      document.head.appendChild(style);
    }
    run();
    new MutationObserver(run).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  };
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
}
```

### 1.2 Sambungkan ke helper yang ada

1. `helpers/stabilize.ts`:
   - `useScenario` dan `useClientScenario`: panggil `await applyDivergences(page, app.target)` di baris pertama.
   - `stabilize`: ganti potongan CSS `a[href="/jobs/references"]{display:none!important}` dengan `NEW_ONLY_CSS`
     (komentar "Departments & Types" dipindah ke `divergences.ts`, sudah ada di kerangka di atas).
2. Pastikan **setiap** spec memanggil salah satu `useScenario`/`useClientScenario` sebelum `goto`:
   `grep -L "useScenario\|useClientScenario" tools/visual-parity/specs/**/*.ts` harus kosong. Kalau ada yang
   tidak, berhenti dan tanya.

### 1.3 Project `regression`

1. `playwright.config.ts`:
   - Hapus `testMatch` di level atas. Project `old` dan `new` mendapat `testMatch: "**/*.parity.ts"`.
   - Tambah project:
     ```ts
     {
       name: "regression",
       testMatch: "**/*.regression.ts",
       use: { parityTarget: "new" as ParityTarget },
       snapshotPathTemplate: "{testDir}/../__screenshots__/regression/{testFileName}/{arg}{ext}",
     },
     ```
     (Project tanpa `dependencies`: tidak menjalankan app lama.)
2. `run-parity.ts`: tambahkan `--pass-with-no-tests` ke ketiga langkah, lalu langkah ketiga setelah `new`:
   `run(["--project=regression", "--no-deps"])`. Exit code akhir = gagal kalau salah satu langkah gagal.
3. `tools/visual-parity/package.json`: script `"regression:update": "playwright test --project=regression --update-snapshots"`.
   Root `package.json`: `"parity:update-regression": "bun run --cwd tools/visual-parity regression:update"`.
4. Aturan baseline regresi (tulis juga sebagai komentar di atas project `regression`):
   - PNG di `__screenshots__/regression/` **di-commit** dan **tidak** dibuat ulang oleh `bun run parity`.
   - Membuat/mengubah baseline regresi hanya lewat `bun run parity:update-regression -- --grep "<nama test>"`,
     lalu **buka setiap PNG baru** (tool Read) dan pastikan isinya sesuai instruksi sebelum commit.
     Sebutkan nama PNG yang berubah di body commit.

**Selesai jika:** `bun run check` dan `bun run verify` hijau; `bun run parity` hijau dengan hasil sama seperti
sebelum tahap ini (tidak ada test regresi, langkah regresi lulus karena `--pass-with-no-tests`). Run parity
menulis ulang PNG baseline app lama; sebelum commit kembalikan PNG yang bukan bagian tahap ini dengan
`git checkout -- tools/visual-parity/__screenshots__` (berlaku untuk semua tahap di 18–22). Commit: `test(root): divergensi yang disetujui dan baseline regresi di harness parity`.

---

## 2. Tahap 2 — Hapus janji yang tidak dijalankan sistem (webclient)

### 2.1 Perubahan kode

| File | Perubahan |
|---|---|
| `src/presentation/components/cart/cart-drawer.tsx` | Hapus seluruh `<div className="border-b border-hairline p-6">` berisi teks complimentary delivery + bar progres, beserta variabel `remaining`, `progress`, dan import `FREE_DELIVERY_THRESHOLD` |
| `src/presentation/lib/constants.ts` | Hapus `FREE_DELIVERY_THRESHOLD` dan `DELIVERY_FEE` (pastikan dengan `grep` tidak ada pemakai lain) |
| `src/presentation/components/layout/footer.tsx` | Teks paragraf menjadi `Join our list for early access to new pieces.` |
| `src/presentation/components/product/product-detail.tsx` | (a) Hapus paragraf "Pickup available at Indonesia Store / Usually ready in 24 hours". (b) Teks status stok habis menjadi `Sold out`. (c) Tombol "Join the Waitlist" diganti `<Button variant="dark" size="lg" className="w-full" disabled>Sold Out</Button>`; hapus `handleJoinWaitlist` |

Cari sisa teks lain: `grep -rniE "complimentary|10% off|first order|pickup|waitlist" apps/webclient/src` harus
kosong (teks "white-glove" di accordion Shipping & Delivery dan halaman info **tetap**, itu bukan janji gratis).

Kalau komponen `Button` belum punya gaya `disabled`, gunakan atribut `disabled` saja (tanpa menambah gaya baru).

### 2.2 Divergensi parity (K32, K33)

Tambahkan ke `OLD_APP_PATCHES`:

```ts
{ decision: "K32", scope: "footer", kind: "replace",
  text: "Join our list and receive 10% off your first order, plus early access to new pieces.",
  with: "Join our list for early access to new pieces." },
{ decision: "K32", scope: "body", kind: "hide", contains: "away from complimentary delivery", closest: "div.border-b" },
{ decision: "K32", scope: "body", kind: "hide", contains: "unlocked complimentary", closest: "div.border-b" },
{ decision: "K32", scope: "main", kind: "hide", contains: "Pickup available at Indonesia Store", closest: "p" },
{ decision: "K33", scope: "main", kind: "replace", text: "Sold out — join the waitlist below", with: "Sold out" },
{ decision: "K33", scope: "main", kind: "replace", text: "Join the Waitlist", with: "Sold Out" },
```

Periksa markup lama di `../khena-website/presentation/components/{layout/footer,cart/cart-drawer,product/product-detail}.tsx`
(`scope` dan `closest` harus cocok; kalau PDP lama tidak dibungkus `<main>`, pakai `body`).

Tombol nonaktif di app baru tetap berbeda gaya dengan tombol aktif lama. Kalau `pdp-variant-soldout` /
`pdp-soldout` gagal **hanya** di area tombol, pindahkan kedua test itu dari `specs/webclient/product.parity.ts`
ke `specs/webclient/product.regression.ts` (isi test sama), hapus PNG lamanya dari
`__screenshots__/product.parity.ts/`, lalu buat baseline regresi (1.3 butir 4).

### 2.3 E2E

- `e2e/cart.spec.ts`: drawer keranjang berisi item **tidak** memuat teks `complimentary`.
- `e2e/product.spec.ts`: varian habis menampilkan tombol `Sold Out` yang `toBeDisabled()`; teks `Pickup available` tidak ada.
- `e2e/checkout-promo.spec.ts`: tambah test **gratis ongkir**:
  1. Buat diskon `free_shipping` sasaran `all_products` lewat admin API. Webclient e2e belum punya helper
     admin: salin pola `adminPost` + login owner dari `apps/webadmin/e2e/helpers/{api,auth}.ts` ke
     `apps/webclient/e2e/helpers/admin.ts` (login lewat `POST /api/admin/auth/sign-in/email` memakai
     `request`, kredensial owner seed yang sama dengan webadmin e2e). Kode unik per test (`uniqueIdentity`).
  2. Checkout guest, terapkan kode → baris ongkir tampil gratis dan total = subtotal.
  3. Bayar lewat `payOrderViaWebhook` (total = subtotal) → order sukses; detail order menampilkan `Discount`.
  Kalau test ini gagal karena bug aplikasi (bukan karena test), perbaiki bug-nya di tahap ini.

**Selesai jika:** `bun run verify` hijau; `bun run --cwd apps/webclient test:e2e` hijau; `bun run parity -- --grep "shell|cart|pdp|landing|shop"`
hijau. Commit: `fix(webclient): hapus janji gratis ongkir, diskon newsletter, pickup, dan waitlist`.

---

## 3. Tahap 3 — Data toko di satu object (K35)

Buat `apps/webclient/src/presentation/lib/site-info.ts`:

```ts
/**
 * Data identitas & kontak toko (K35). SATU-SATUNYA tempat nilai ini ditulis; halaman menyusun
 * format tampilannya sendiri. Nomor WhatsApp TIDAK di sini: ada di env (beda per environment).
 */
export const SITE_INFO = {
  brandName: "Khena",
  email: "hello@khena.co.id",
  phone: "+62 812 3486 7890",
  hours: { days: "Monday–Friday", time: "09.00–18.00" },
  address: { street: "Jl. Senopati No. 25", district: "Jakarta Selatan", country: "Indonesia" },
  showroomCity: "Jakarta",
  mapsUrl: "https://maps.google.com/?q=Jl.+Senopati+No.+25+Jakarta+Selatan",
  instagramUrl: "https://instagram.com/khena.living",
} as const;
```

Salin karakter **persis** dari kode sekarang (tanda `–` adalah en dash). Ganti pemakaian:

| File | Teks yang disusun dari `SITE_INFO` (format tampilan **tidak berubah**) |
|---|---|
| `app/contact/page.tsx` | Email, Phone; Hours `${days} / ${time}`; Location `${street} / ${district}, ${country}` |
| `app/showroom/page.tsx` | Email, Phone; Hours `${days} · ${time}`; alamat `${street}, ${district}, ${country}`; eyebrow `Our Showroom — ${showroomCity}`; metadata `Visit the Khena showroom in ${showroomCity}.`; `GOOGLE_MAPS_URL` → `mapsUrl` |
| `presentation/components/layout/footer.tsx` | Link Instagram |
| `presentation/lib/static-info-pages.ts` | Email di teks Privacy (`...by contacting ${SITE_INFO.email}.`) |

Teks pemasaran (judul, deskripsi layanan, dsb.) **tidak** dipindah. Data perusahaan untuk dokumen order di
backend (`apps/backend/src/application/order/company-info.ts`) **tidak** diubah di instruksi ini.

**Selesai jika:** `grep -rnE "khena\.co\.id|Senopati|\+62 812|instagram\.com|maps\.google" apps/webclient/src`
hanya menemukan `site-info.ts`; `bun run verify` hijau; `bun run parity -- --grep "contact|showroom|info|shell"`
hijau tanpa divergensi baru (tampilan tidak berubah). Commit: `refactor(webclient): data kontak toko di satu object site-info`.

---

## 4. Tahap 4 — Backend: section CMS katalog (K34)

### 4.1 Dependency dan port

1. `bun add --cwd apps/backend pdf-lib`.
2. Port `apps/backend/src/application/ports/pdf-inspector.port.ts`:
   ```ts
   export interface PdfInspector {
     /** Jumlah halaman. Melempar BusinessRuleError("invalid pdf file") kalau PDF tidak bisa dibaca. */
     pageCount(bytes: Uint8Array): Promise<number>;
   }
   ```
3. Adapter `apps/backend/src/infrastructure/pdf/pdf-lib-inspector.ts`:
   `PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })` → `getPageCount()`; error apa pun
   → `BusinessRuleError("invalid pdf file")`. Daftarkan di `container.ts`.

### 4.2 Bentuk data dan aturan

1. `packages/shared/src/dto/page-content.ts`:
   ```ts
   /** Katalog PDF storefront. `sizeBytes` & `pageCount` diisi backend, nilai dari client diabaikan. */
   export interface CatalogueFileData {
     edition: string;
     fileUrl: MediaUrl;
     fileName: string;
     sizeBytes: number;
     pageCount: number;
     updatedAt: string;
   }
   ```
   `PageContentMap` tambah `catalogue: { file: CatalogueFileData }`.
2. `apps/backend/src/domain/cms/page.ts`:
   - `PAGE_SECTIONS` tambah `catalogue: ["file"]`; validator bentuk data `catalogue/file` (pola validator
     `assembly/manuals`): `edition` string 1–100, `fileUrl` string wajib, `fileName` string ≤ 255,
     `sizeBytes`/`pageCount` angka (boleh 0 dari client, akan ditimpa), `updatedAt` string.
   - `allowsPdf` juga `true` untuk `catalogue/file`.
   - Konstanta `MAX_CATALOGUE_PDF_BYTES = 50 * 1024 * 1024`; `maxBytesFor` memakai batas ini untuk PDF di
     `catalogue/file` (PDF assembly tetap 20 MB).
3. Use case create/update CMS (`application/cms/page-use-cases.ts`, baca dulu alur `@file:`): tambahkan fungsi
   `applyCatalogueFileMeta` di `application/cms/catalogue-file.ts`, dipanggil **hanya** untuk `catalogue/file`
   setelah file diupload dan sebelum data disimpan:
   - `fileUrl` merujuk file yang **baru diupload** di request ini → `sizeBytes = bytes.length`,
     `pageCount = await pdf.pageCount(bytes)`, `fileName` = nama file asli yang diupload, `updatedAt = clock.now().toISOString()`.
   - Tidak ada file baru dan `fileUrl` sama dengan penanda `storage:` di baris tersimpan → salin `sizeBytes`,
     `pageCount`, `fileName`, `updatedAt` dari baris tersimpan (nilai client diabaikan).
   - Selain itu (mis. `fileUrl` kosong/URL lain) → `BusinessRuleError("catalogue file is required")`.
   - Hitung `pageCount` **sebelum** `uow.run` (bukan layanan luar, tapi kerja CPU tidak perlu menahan transaksi).
4. Periksa batas ukuran body request backend (`apps/backend/src/main.ts` / konfigurasi Elysia/Bun). Kalau batasnya
   di bawah 55 MB, berhenti dan tanya.
5. Seed `--sample` **tidak** membuat katalog (tidak ada file contoh).

### 4.3 Test (`application/cms/page-use-cases.test.ts` atau file baru di folder yang sama)

PDF uji dibuat di test dengan `pdf-lib` (`PDFDocument.create()`, `addPage()` ×3, `save()`):

- Upload PDF 3 halaman → `pageCount` 3, `sizeBytes` = panjang byte, `pageCount: 999` dari client diabaikan.
- Byte diawali `%PDF` tapi rusak → `invalid pdf file`.
- PDF > 50 MB → error ukuran yang sudah ada; PDF 21 MB di `catalogue/file` **lolos**, di `assembly/manuals` tetap ditolak.
- Update hanya `edition` (tanpa file baru) → meta lama tetap.
- Tanpa file sama sekali → `catalogue file is required`.
- Endpoint publik `GET /api/pages?page=catalogue&section=file` mengembalikan `fileUrl` berupa URL publik.

**Selesai jika:** `bun run verify` hijau. Tidak ada migrasi (tabel `pages` sudah ada). Commit:
`feat(backend): katalog pdf di cms dengan ukuran dan jumlah halaman otomatis`.

---

## 5. Tahap 5 — Webadmin: editor katalog di Pages

1. `presentation/pages/pages/pagesSections.ts`: tambah di **paling akhir**
   `{ value: "catalogue", label: "Catalogue", subtitle: "Upload the catalogue PDF offered on the storefront catalogue page" }`.
   Sesuaikan `pagesApiMap.ts`/`pagesMapper.ts` (section UI `catalogue` ↔ page `catalogue`, section `file`).
2. `CatalogueEditor.tsx` (pakai `AssemblyManualsEditor.tsx` + `AssemblyManualModal.tsx` sebagai template gaya):
   - `TextInput` "Edition" (wajib, maks 100), placeholder `2026 Edition`.
   - `FileInput` "Catalogue PDF" (accept `application/pdf`; validasi client maks 50 MB dengan pesan
     `File must be 50 MB or smaller`).
   - Info file tersimpan: nama file, ukuran (format `12.4 MB`, lihat 6 butir 3), `<n> pages`, tanggal update,
     tombol "Open" (tautan `fileUrl`, tab baru). Kosong → teks `No catalogue uploaded yet`.
   - Status publish dan tombol simpan mengikuti pola editor section lain (multipart `@file:`).
   - Error backend (`invalid pdf file`, `catalogue file is required`) tampil lewat pola error yang sudah ada.
3. Divergensi: tambah ke `NEW_ONLY_SELECTORS` `{ decision: "K34", selector: '[id$="-tab-catalogue"]' }`
   (periksa id yang benar-benar dirender Mantine `Tabs.Tab` di DevTools; sesuaikan selector kalau beda).
4. Regresi: `specs/webadmin/pages-catalogue.regression.ts` dengan fixture `fixtures/new/pages-catalogue-empty.json`
   dan `pages-catalogue-full.json` (salin `pages-full.json`, tambah baris `catalogue/file`): tab Catalogue
   kosong dan terisi.
5. E2E `e2e/pages.spec.ts`: upload `e2e/fixtures/catalogue-3-pages.pdf` (buat sekali dengan skrip bun memakai
   `pdf-lib` dari `apps/backend/node_modules`, commit file PDF-nya, jangan commit skripnya) → info menampilkan `3 pages`;
   upload file `.txt` berekstensi `.pdf` → error tampil.

**Selesai jika:** `bun run verify` hijau; e2e webadmin `pages.spec.ts` hijau; `bun run parity -- --grep "pages"`
hijau (termasuk regresi baru). Commit: `feat(webadmin): editor katalog pdf di pages`.

---

## 6. Tahap 6 — Webclient: halaman katalog membaca CMS

1. Domain `src/domain/entities/info-content.ts`: `CatalogueFile { edition; fileUrl; fileName; sizeBytes; pageCount }`.
2. Port `InfoContentRepository.getCatalogue(): Promise<CatalogueFile | null>`; adapter
   `HttpInfoContentRepository` memakai `rows("catalogue", "file")` + mapper `toCatalogueFile` di
   `infrastructure/mappers/info-content.ts` (baris pertama, atau `null`). Use case `getCatalogue` di
   `application/info/info.use-cases.ts`.
3. `src/presentation/lib/format.ts`: `formatFileSize(bytes)` → `< 1 MiB`: `${Math.round(bytes / 1024)} KB`;
   selainnya `${(bytes / 1048576).toFixed(1)} MB` (13002342 → `12.4 MB`). Pakai rumus yang sama di webadmin (5 butir 2).
4. `app/info/[slug]/page.tsx` cabang `catalogue`: ambil katalog di server, teruskan ke `CataloguePage`.
5. `catalogue-page.tsx`: nilai meta dari props — Edition `edition`, Pages `${pageCount} Pages`, Format `PDF`,
   File size `formatFileSize(sizeBytes)`. Katalog `null` → meta disembunyikan dan form diganti teks
   `The catalogue is not available yet. Please check back soon.` (gaya paragraf `text-sm text-muted` yang sudah ada).
6. `catalogue-lead-form.tsx`: terima prop `fileUrl`; hapus konstanta `CATALOGUE_FILE_URL`; setelah sukses
   `window.location.assign(fileUrl)`.
7. Hapus `public/downloads/khena-catalogue.pdf` (dan folder `downloads` kalau kosong) serta `CATALOGUE_META`.
8. Parity: fixture `fixtures/new/wc-info.json` (dan skenario lain yang membuka `/info/catalogue`) tambah respons
   `GET /api/pages` untuk `page=catalogue&section=file` (lihat cara `mock-api.ts` mencocokkan query) dengan
   `edition: "2026 Edition"`, `pageCount: 84`, `sizeBytes: 13002342`, `fileUrl` ke aset mock port 9000.
   Spec `catalogue request sent`: route intercept diganti ke `fileUrl` fixture. Hasil: tiga test katalog tetap
   dibanding ke app lama dan lulus. Regresi `specs/webclient/info-catalogue.regression.ts`: katalog belum ada.
9. E2E `e2e/info.spec.ts`: sebelum test katalog, upload PDF 3 halaman lewat admin API (helper `admin.ts` dari
   tahap 2; multipart ke endpoint CMS); halaman menampilkan `3 Pages`; submit form → navigasi ke URL PDF
   (intercept `**/pages/catalogue/file/**`). Test kondisi belum ada katalog **tidak** dibuat di e2e (DB bersama);
   cukup regresi parity.

**Selesai jika:** `bun run verify` hijau; e2e webclient hijau; `bun run parity` **penuh** hijau. Perbarui status
18 di README. Commit: `feat(webclient): halaman katalog membaca pdf dari cms`.

## 7. Checklist pengujian manual

- [ ] Drawer keranjang tidak lagi menyebut complimentary delivery; promo `free_shipping` membuat ongkir 0.
- [ ] Footer tidak menjanjikan diskon 10%.
- [ ] Produk habis: tombol "Sold Out" tidak bisa diklik, tidak ada toast.
- [ ] Upload katalog 84 halaman di webadmin → `/info/catalogue` menampilkan `84 Pages` dan ukuran yang benar.
- [ ] Ubah email di `site-info.ts` → berubah di Contact, Showroom, dan Privacy sekaligus.

## 8. Di Luar Scope (JANGAN dikerjakan)

- Fitur waitlist (09).
- SMTP / pengiriman email (09, instruksi berikutnya setelah 22).
- Data kontak lewat CMS/Settings, data perusahaan di dokumen order backend.
- Menghapus atau mengganti PDF lama di storage saat katalog diganti (objek lama dibiarkan, sama dengan 16).
