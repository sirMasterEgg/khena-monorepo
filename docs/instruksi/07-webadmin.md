# 07 — Webadmin (Vite + React + Mantine)

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau API backend berbeda dari dokumen ini, **berhenti dan
> tanyakan**. Jangan mengubah backend dari instruksi ini, kecuali perbaikan bug kecil yang
> dilaporkan di pesan commit.

## Hubungan dengan Instruksi Sebelumnya

- **06 harus sudah selesai.** Semua endpoint admin (04–06) dan seed `--sample` sudah ada.
- Kontrak data: DTO di `@khena/shared` (`dto/access.ts`, `dto/catalog.ts`, `dto/order.ts`), envelope di
  `envelope.ts`, permission di `permissions.ts`. **Jangan** mendefinisikan ulang tipe DTO di webadmin.
- Auth admin mengikuti bagian 10 instruksi lama 01 ("Dampak ke frontend dashboard") dengan satu
  perbedaan dari 04: token CSRF diambil dari **body** `GET /api/admin/auth/csrf` dan disimpan di memori
  (cookie CSRF httpOnly, tidak bisa dibaca JS).
- Referensi tampilan/alur lama: `../khena-backpanel/src/pages/` (sign-in, categories, color, products,
  orders, settings). Ambil **alur dan field**, bukan kodenya.
- Keputusan owner: K8 (RBAC), K6 (log ke backend), K16 (e2e Playwright), K17 (clean architecture).

## 0. Ringkasan

```
apps/webadmin/src/
├── domain/                       aturan bisnis murni yang dipakai UI (format tampilan ada di presentation/lib)
│   ├── order/order-status.ts     transisi status yang boleh ditawarkan (salinan aturan 06 §2.2)
│   └── access/permission.ts      can(permissions, code), canAny(...)
├── application/
│   ├── ports/                    CategoryRepository, ColorRepository, ProductRepository, OrderRepository,
│   │                             AccessRepository, AuthGateway, ActionLogger
│   └── <modul>/*.ts              use case (fungsi/kelas tipis yang memanggil port + aturan domain)
├── infrastructure/
│   ├── config/env.ts
│   ├── http/{api-client.ts, api-error.ts, csrf-store.ts}
│   ├── repositories/http-*.repository.ts
│   ├── auth/better-auth-admin-gateway.ts
│   └── logging/http-action-logger.ts
├── presentation/
│   ├── main.tsx, app/{App.tsx, router.tsx, providers.tsx, query-client.ts}
│   ├── stores/session.store.ts   zustand: me, status
│   ├── hooks/                    useCategories(), useCreateCategory(), ... (TanStack Query)
│   ├── components/               AppLayout, PageHeader, DataTable, ConfirmDelete, MoneyText, StatusBadge, RequirePermission
│   ├── pages/                    satu folder per modul
│   └── lib/{format.ts, error-message.ts}
└── container.ts                  rangkai adapter → use case
```

Halaman dan permission:

| Route | Halaman | Permission untuk melihat |
|---|---|---|
| `/login` | Masuk | - (hanya tamu) |
| `/` | Beranda (sapaan + pintasan sesuai permission) | login |
| `/categories` | Kategori | `category.read` |
| `/colors` | Warna | `color.read` |
| `/products`, `/products/new`, `/products/:id` | Produk, varian, stok, gambar | `product.read` (stok: `stock.read`) |
| `/orders`, `/orders/:id` | Order | `order.read` |
| `/settings/roles` | Role & permission | `role.read` |
| `/settings/administrators` | Administrator | `administrator.read` |
| `/account/password` | Ganti password | login |
| `*` | 404; akses tanpa permission → halaman 403 | - |

Tombol aksi (tambah/ubah/hapus/ubah status/adjust stok) **disembunyikan** kalau permission terkait
tidak ada. Backend tetap menjadi penjaga utama (403).

---

## 1. Tahap 1 — Infrastruktur HTTP, auth, log

### 1.1 Error: `application/shared/app-error.ts` dan `infrastructure/http/api-error.ts`

Presentation perlu membaca error (untuk pesan & mapping field), tetapi tidak boleh import infrastructure.
Karena itu kelas dasarnya ada di **application**, dan infrastructure meng-extend-nya:

```ts
// application/shared/app-error.ts
import type { ErrorCode } from "@khena/shared";

/** Error yang dilihat presentation: dari backend (envelope { error }) atau jaringan. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | "NETWORK_ERROR",
    message: string,
    readonly details: unknown = null,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}
```

```ts
// infrastructure/http/api-error.ts
import { AppError } from "../../application/shared/app-error";

/** Dibuat interceptor axios. Presentation cukup memeriksa `isAppError`. */
export class ApiError extends AppError {}
```

### 1.2 `infrastructure/http/api-client.ts`

Axios instance:

| Opsi | Nilai |
|---|---|
| `baseURL` | `${env.apiBaseUrl}/api` |
| `withCredentials` | `true` (cookie `khena-admin.session_token`) |
| `timeout` | 20000 |
| Request interceptor | Method selain GET/HEAD/OPTIONS → header `X-CSRF-Token` dari `csrfStore.get()` |
| Response interceptor (sukses) | Kembalikan `response.data` apa adanya (envelope) |
| Response interceptor (error) | Body `isErrorEnvelope` → `ApiError(status, code, message, details)`; tanpa response → `ApiError(0, "NETWORK_ERROR", "network error")` |
| Retry CSRF | Kalau `403` + `message === "invalid csrf token"` dan request belum di-retry: `GET /admin/auth/csrf`, simpan token, ulangi **sekali** |
| 401 | Panggil callback `onUnauthorized` yang didaftarkan presentation (reset session store, arahkan ke `/login`). Jangan import presentation dari sini |

Helper bertipe:

```ts
export async function getData<T>(url: string, params?: object): Promise<T>;            // DataEnvelope<T>.data
export async function getList<T>(url: string, params?: object): Promise<ListEnvelope<T>>;
export async function sendData<T>(method: "post" | "patch" | "delete", url: string, body?: unknown): Promise<T>;
```

`csrf-store.ts`: variabel modul `let token: string | null` + `get/set/clear`. **Bukan** zustand (tidak perlu
re-render, dan infrastructure tidak boleh bergantung pada state React).

### 1.3 Auth

`application/ports/auth-gateway.port.ts`:

```ts
export interface AuthGateway {
  signIn(email: string, password: string): Promise<void>;     // gagal → AppError (code dari better-auth)
  signOut(): Promise<void>;
  changePassword(input: { currentPassword: string; newPassword: string; revokeOtherSessions: boolean }): Promise<void>;
  getMe(): Promise<MeDto | null>;                               // 401 → null
  refreshCsrf(): Promise<void>;
}
```

`infrastructure/auth/better-auth-admin-gateway.ts`:

- `createAuthClient({ baseURL: env.apiBaseUrl, basePath: "/api/admin/auth", fetchOptions: { credentials: "include" } })`
  dari `better-auth/react` (atau `better-auth/client`).
- `signIn` → `authClient.signIn.email(...)`. Kalau `error` → `AppError(status, "UNAUTHORIZED", "invalid email or password")`
  untuk `INVALID_EMAIL_OR_PASSWORD`, selain itu pesan generik. Sukses → `refreshCsrf()`.
- `signOut` → `authClient.signOut()` lalu `csrfStore.clear()`.
- `changePassword` → `authClient.changePassword(...)`; kalau `revokeOtherSessions` → `refreshCsrf()` (sesi diganti, token lama tidak berlaku, 01 §10).
- `getMe` → `getData<MeDto>("/admin/auth/me")`, `401` → `null`.
- `refreshCsrf` → `getData<CsrfTokenDto>("/admin/auth/csrf")` → `csrfStore.set`.

### 1.4 Log (`infrastructure/logging/http-action-logger.ts`)

Implementasi `ActionLogger` (00 §7.4):

```ts
export interface ActionLogger {
  log(event: string, context?: ClientLogContext, level?: ClientLogLevel): void;
}
```

| Perilaku | Nilai |
|---|---|
| Antrian | Array di memori, maksimal 200 (lebih dari itu, entri terlama dibuang) |
| Flush | tiap 5 detik, saat antrian ≥ 20, saat `pagehide` dan `visibilitychange` → `hidden` |
| Kirim | `fetch(\`${env.apiBaseUrl}/api/logs\`, { method: "POST", credentials: "include", keepalive: true, headers: { "Content-Type": "application/json" }, body })` dengan `{ source: "webadmin", entries }` maks 50 per batch |
| `path` | `location.pathname` (tanpa query) |
| Gagal kirim | Entri **dibuang** (jangan retry tanpa batas, jangan `console`) |
| Event tidak cocok `LOG_EVENT_PATTERN` | Diabaikan di sisi client juga |

**Tidak** memakai axios (supaya `keepalive` dan tidak memicu interceptor 401).

**Selesai jika:** typecheck bersih, `bun run arch` OK. Commit: `feat(webadmin): http client, gateway auth, dan logger`.

---

## 2. Tahap 2 — Shell aplikasi: provider, sesi, layout, routing, log otomatis

### 2.1 Provider (`presentation/app/providers.tsx`)

- `MantineProvider` (tema default, `primaryColor` bebas, font sistem), `Notifications`, `ModalsProvider`,
  `DatesProvider` (`locale: "id"`, `timezone: "Asia/Jakarta"`).
- `QueryClientProvider` dengan client dari `query-client.ts`:

```ts
export function createQueryClient(logger: ActionLogger) {
  return new QueryClient({
    defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } },
    queryCache: new QueryCache({
      onError: (error, query) =>
        logger.log("query.failure", { queryKey: String(query.queryKey[0]), errorCode: codeOf(error) }, "warn"),
    }),
    mutationCache: new MutationCache({
      // Setiap mutation WAJIB punya meta.action, mis. "catalog.category.create".
      onSuccess: (_d, _v, _c, mutation) => logger.log(`${actionOf(mutation)}.success`),
      onError: (error, _v, _c, mutation) =>
        logger.log(`${actionOf(mutation)}.failure`, { errorCode: codeOf(error) }, "warn"),
    }),
  });
}
```

`actionOf(mutation)` membaca `mutation.options.meta?.action`. Deklarasikan tipe `meta` lewat module
augmentation `@tanstack/react-query` (`Register { mutationMeta: { action: string } }`) supaya meta **wajib** dan bertipe.

### 2.2 Sesi (`presentation/stores/session.store.ts`, zustand)

```ts
interface SessionState {
  status: "loading" | "authenticated" | "anonymous";
  me: MeDto | null;
  setMe(me: MeDto | null): void;
}
```

`<SessionBootstrap>`: saat app dimuat, `authGateway.getMe()` → kalau ada, `refreshCsrf()` lalu `authenticated`;
kalau null, `anonymous`. Selama `loading` tampilkan `<Loader>` penuh layar.

### 2.3 Routing (`presentation/app/router.tsx`, `react-router` mode data: `createBrowserRouter`)

- `<GuestOnly>`: `/login` hanya untuk `anonymous`, selain itu redirect `/`.
- `<RequireAuth>`: semua route lain; `anonymous` → redirect `/login?next=<path>`.
- `<RequirePermission code>`: tanpa permission → halaman 403 ("Anda tidak punya akses ke halaman ini").
- Page view: komponen `<PageViewLogger>` di layout yang memanggil `logger.log("page.view", { route })` setiap
  `location.pathname` berubah, dengan `route` = pola route (`useMatches()` → `id`/`path` terakhir), **bukan** path berisi id.
- `errorElement` + `window.addEventListener("error"/"unhandledrejection")` → `logger.log("app.error", { name, message }, "error")` (message dipotong 200).

### 2.4 Layout

`AppShell` Mantine: navbar kiri berisi menu yang **difilter permission**, header berisi nama admin, role,
tombol "Ganti password" dan "Keluar" (`auth.sign_out` dicatat). Judul halaman memakai `<PageHeader title actions>`.

### 2.5 Halaman Login

Form `email` + `password` (RHF + zod: email valid, password minimal 8). Submit → `signIn` →
`me` → redirect ke `next` atau `/`. Gagal → pesan "Email atau password salah" di atas form.
Log `auth.sign_in.success` / `auth.sign_in.failure` (`errorCode`). Tombol submit `loading` selama proses.

### 2.6 `presentation/lib/error-message.ts`

Peta `AppError.code` → teks Indonesia, dipakai notifikasi:

| code | Teks |
|---|---|
| `VALIDATION_ERROR` | "Data tidak valid. Periksa kembali isian Anda." |
| `UNAUTHORIZED` | "Sesi Anda berakhir. Silakan masuk kembali." |
| `FORBIDDEN` | "Anda tidak punya akses untuk aksi ini." |
| `NOT_FOUND` | "Data tidak ditemukan atau sudah dihapus." |
| `CONFLICT` | `"Data sudah ada: " + message` |
| `BAD_REQUEST` | Terjemahan pesan backend yang dikenal (tabel di file, mis. `"category has products"` → "Kategori masih memiliki produk"); kalau tidak dikenal, tampilkan `message` apa adanya |
| `PAYLOAD_TOO_LARGE` | "Ukuran file maksimal 5 MB." |
| `UNSUPPORTED_MEDIA_TYPE` | "Format file harus JPG, PNG, atau WebP." |
| `NETWORK_ERROR` | "Tidak dapat terhubung ke server." |
| lainnya | "Terjadi kesalahan. Coba lagi." |

**Selesai jika:** login/logout berjalan terhadap backend dev (seed `admin@khena.local`/`password123`),
menu tampil sesuai permission Owner, file log backend berisi `page.view` dan `auth.sign_in.success`
ber-actor `admin:<id>`. Commit: `feat(webadmin): shell aplikasi, sesi, routing, dan login`.

---

## 3. Tahap 3 — Pola modul + Kategori (contoh lengkap)

### 3.1 Pola per modul (wajib diikuti semua modul)

1. **Port** `application/ports/category-repository.port.ts`:
   ```ts
   export interface CategoryRepository {
     list(query: { page: number; limit: number; search?: string; status?: CategoryStatus }): Promise<ListEnvelope<CategoryDto>>;
     get(id: string): Promise<CategoryDto>;
     create(input: CategoryInput): Promise<CategoryDto>;
     update(id: string, input: Partial<CategoryInput>): Promise<CategoryDto>;
     remove(id: string): Promise<void>;
   }
   ```
2. **Adapter** `infrastructure/repositories/http-category.repository.ts` memakai `getList/getData/sendData`.
3. **Use case** `application/catalog/category.use-cases.ts`: fungsi tipis
   (`listCategories(repo, query)`, `createCategory(repo, input)`, ...) yang menormalisasi input (trim,
   slug kosong → `undefined`). Kalau tidak ada aturan, cukup meneruskan, tetapi **tetap** lewat sini supaya
   presentation tidak memanggil repository langsung.
4. **Container** `container.ts`: `export const container = { categories: new HttpCategoryRepository(apiClient), ... }`.
5. **Hook** `presentation/hooks/categories.ts`:
   ```ts
   export const categoryKeys = {
     all: ["categories"] as const,
     list: (q: CategoryListQuery) => ["categories", "list", q] as const,
     detail: (id: string) => ["categories", "detail", id] as const,
   };

   export function useCategories(q: CategoryListQuery) {
     return useQuery({ queryKey: categoryKeys.list(q), queryFn: () => listCategories(container.categories, q), placeholderData: keepPreviousData });
   }

   export function useCreateCategory() {
     const qc = useQueryClient();
     return useMutation({
       mutationFn: (input: CategoryInput) => createCategory(container.categories, input),
       meta: { action: "catalog.category.create" },
       onSuccess: () => qc.invalidateQueries({ queryKey: categoryKeys.all }),
     });
   }
   ```
6. **Halaman** `presentation/pages/categories/`:
   - `CategoriesPage.tsx`: `PageHeader` + tombol "Tambah kategori" (kalau `category.create`), filter
     (`TextInput` search dengan debounce 300 ms, `Select` status), `Table` (nama, slug, status badge, jumlah
     produk, diubah oleh/pada), `Pagination`. State filter & halaman disimpan di **query string URL**
     (`useSearchParams`) supaya bisa di-refresh/bookmark.
   - `CategoryFormModal.tsx`: RHF + zod (`name` 2–120, `slug` opsional pola slug, `status`, `sortOrder` ≥ 0),
     dipakai untuk tambah & ubah. Error `VALIDATION_ERROR` dari backend dipetakan ke field (`details[].path`).
   - Hapus: `modals.openConfirmModal` → `useDeleteCategory`.
   - Notifikasi sukses ("Kategori disimpan") / gagal (`error-message.ts`).
7. **E2E** (tahap 7).

Nama `meta.action` **sama** dengan nama use case backend (`catalog.category.create`, dst.).

### 3.2 Format tampilan (`presentation/lib/format.ts`)

- `formatRupiah(n)` → `Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 })`.
- `formatDateTime(iso)` → `dayjs(iso).tz("Asia/Jakarta").format("DD MMM YYYY HH:mm")` (plugin utc + timezone).
- `formatActor("admin:0193…")` → tampilkan apa adanya, kecuali `admin:<id>` milik admin yang sedang login → "Anda".

**Selesai jika:** CRUD kategori lengkap di UI terhadap backend dev, notifikasi tampil, filter tersimpan di
URL, log `catalog.category.create.success` tercatat di backend. Commit: `feat(webadmin): halaman kategori`.

---

## 4. Tahap 4 — Warna dan Produk

### 4.1 Warna (`/colors`)

Tiru kategori. Kolom: swatch (kotak warna `hexCode`), nama, hex. Form: `name`, `hexCode` (`ColorInput` Mantine, format hex).

### 4.2 Daftar produk (`/products`)

Filter: search, kategori (`Select` dari `GET /admin/categories?limit=100`), status. Kolom: thumbnail, nama,
base SKU, kategori, jumlah varian, total stok (merah kalau 0), rentang harga, status, diubah. Klik baris → detail.

### 4.3 Tambah produk (`/products/new`)

Satu form (RHF + zod + `useFieldArray` untuk varian):

| Bagian | Field |
|---|---|
| Info | nama, slug (opsional, placeholder = slug otomatis dari nama), base SKU (otomatis huruf besar), kategori, status, deskripsi (`Textarea`), material |
| Pengiriman | berat (gram, wajib), panjang/lebar/tinggi (cm, opsional), batas peringatan stok |
| Varian (min. 1, maks. 50) | SKU (prefill `<baseSku>-`), warna (`Select`, opsional), harga, harga coret (opsional), visibility, stok awal |

Validasi client mengikuti aturan domain 05 §4.2 (SKU diawali base SKU, harga coret > harga, dll.).
Simpan → redirect ke `/products/:id`.

### 4.4 Detail produk (`/products/:id`)

Tab Mantine:

| Tab | Isi | Permission aksi |
|---|---|---|
| Info | Form ubah info produk (tanpa varian). Base SKU read-only kalau sudah punya varian | `product.update` |
| Varian | Tabel varian (SKU, warna, harga, harga coret, visibility, stok). Tambah/ubah (modal), hapus (confirm). Tombol "Atur stok" per varian → modal `quantity` (+/−) + `note` wajib. Tombol "Riwayat" → `Drawer` daftar `stock_movements` (tanggal, perubahan, alasan, saldo, oleh) dengan pagination | `product.update`, `stock.create`, `stock.read` |
| Gambar | Grid gambar (alt text, varian, urutan). Upload: `FileInput multiple accept="image/jpeg,image/png,image/webp"` + pilih varian (opsional) + alt text → `POST multipart` (axios `FormData`). Validasi client: maks 10 file, maks 5 MB. Ubah alt text/urutan/varian, hapus | `product.update` |
| Audit | Dibuat/diubah oleh & pada | - |

Tombol "Hapus produk" di header (confirm, `product.delete`) → kembali ke daftar.

**Selesai jika:** semua alur di atas berjalan terhadap backend dev dengan data seed; error backend
(`insufficient stock`, `variant sku must start with ...`) tampil dalam bahasa Indonesia.
Commit: `feat(webadmin): halaman warna dan produk`.

---

## 5. Tahap 5 — Order

### 5.1 Daftar (`/orders`)

Filter: status, status bayar, search (invoice/nama/email), rentang tanggal (`DatePickerInput type="range"`).
Kolom: invoice, tanggal, pembeli (+ badge "Tamu" kalau `isGuest`), total, status (badge), pembayaran (badge),
jumlah item. Default urut terbaru. Klik → detail.

### 5.2 Detail (`/orders/:id`)

- Kartu: info order, pembeli, alamat kirim, kurir + resi, pembayaran (tipe, dibayar pada, kedaluwarsa),
  pembatalan (alasan, waktu), catatan admin, audit.
- Tabel item (SKU, produk, warna, harga, qty, subtotal) + ringkasan (subtotal, ongkir, total).
- Panel **Ubah status** (`order.update`): `Select` hanya berisi status tujuan yang diizinkan
  `domain/order/order-status.ts` (salinan `ORDER_TRANSITIONS` + aturan unpaid hanya bisa `cancelled`);
  field resi muncul & wajib kalau tujuan `shipped`; catatan admin opsional. Pilih `cancelled` → confirm modal
  "Stok akan dikembalikan. Kalau order sudah dibayar, refund dilakukan manual di luar sistem."
- Tampilkan timeline sederhana dari field waktu yang ada (dibuat, dibayar, dibatalkan).

**Selesai jika:** buat order lewat `curl` checkout (06 §5.2), lalu ubah status di UI sampai `completed`;
order lain dibatalkan → stok varian kembali (cek di halaman produk). Commit: `feat(webadmin): halaman order`.

---

## 6. Tahap 6 — Pengaturan: role, administrator, ganti password

### 6.1 Role (`/settings/roles`)

Tabel role (nama, deskripsi, jumlah permission, badge "Sistem"). Form modal: nama, deskripsi, dan
**grid checkbox** permission dikelompokkan per modul dari `PERMISSION_REGISTRY` (`@khena/shared`), dengan
checkbox "pilih semua" per modul. Role sistem: tombol ubah/hapus disembunyikan.

### 6.2 Administrator (`/settings/administrators`)

Tabel (nama, email, role). Tambah: nama, email, password (+ konfirmasi), role. Ubah: nama, email, role,
password opsional (kosong = tidak diubah; helper text "Mengganti password akan mengeluarkan admin ini dari
semua perangkat"). Baris milik admin yang sedang login tidak punya tombol hapus.

### 6.3 Ganti password (`/account/password`)

Password lama, baru (8–128, ada huruf & angka), konfirmasi, checkbox "Keluarkan dari perangkat lain"
(default aktif). Sukses → notifikasi; log `auth.change_password.success`.

**Selesai jika:** buat role "Staf Katalog" (hanya `category.*`, `product.read`), buat admin dengan role itu,
login sebagai admin tersebut di jendela private: menu hanya Kategori & Produk, tombol tambah produk tidak
ada, membuka `/orders` → halaman 403. Commit: `feat(webadmin): pengaturan role, administrator, dan password`.

---

## 7. Tahap 7 — E2E Playwright

### 7.1 Konfigurasi

`playwright.config.ts` (ganti versi dari 02):

```ts
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:5174",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      // Backend KHUSUS e2e: DB khena_test, provider fake, port 5100 (03 §1.3).
      command: "bun run --cwd ../backend start:e2e",
      url: "http://localhost:5100/api/health",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: "bunx vite --port 5174 --strictPort",
      url: "http://localhost:5174",
      env: { VITE_API_BASE_URL: "http://localhost:5100" },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
```

Reset DB test dilakukan **sebelum** Playwright dijalankan (bukan di `globalSetup`), karena backend
menjalankan sinkron permission saat start dan akan gagal kalau tabel belum ada. Ubah script di
`apps/webadmin/package.json`:

```json
"test:e2e": "bun run --cwd ../backend db:reset:test && playwright test"
```


> Butuh `bun run db:up` (Postgres + MinIO). Kalau docker mati, test gagal: **laporkan**, jangan di-skip.

### 7.2 Helper

- `e2e/helpers/auth.ts`: `loginAsOwner(page)` lewat UI login, dan `storageState` per worker untuk
  mempercepat (simpan di `e2e/.auth/`, sudah di-gitignore).
- `e2e/helpers/api.ts`: `createOrderViaApi(request, items)` → `POST http://localhost:5100/api/checkout`
  (provider fake), dan `payOrderViaWebhook(request, invoice, total)` → hitung signature
  `sha512(invoice + "200" + total + ".00" + "test-server-key")` di Node (`node:crypto`) lalu `POST` webhook.
- `e2e/fixtures/`: `chair.png` (PNG kecil yang valid, buat sekali dengan script dan commit) dan
  `fake-image.png` (file teks biasa yang diberi nama `.png`).

### 7.3 Skenario wajib

| File | Skenario |
|---|---|
| `auth.spec.ts` | Login salah → pesan error; login benar → beranda + nama admin; logout → kembali ke `/login`; buka `/products` tanpa login → redirect `/login?next=/products` |
| `categories.spec.ts` | Tambah kategori unik → muncul di tabel; slug duplikat → pesan konflik; ubah nama; hapus kategori yang masih punya produk (`Sofa`) → pesan "Kategori masih memiliki produk"; hapus kategori kosong → hilang |
| `products.spec.ts` | Tambah produk 2 varian → detail tampil dengan stok awal; SKU varian tanpa prefix base SKU → error; atur stok −999 → error stok; atur stok +3 → stok bertambah + riwayat; upload `chair.png` → gambar tampil; upload `fake-image.png` → error format |
| `orders.spec.ts` | Order dibuat via API + dibayar via webhook → muncul di daftar dengan status bayar "Lunas"; ubah ke Diproses → Dikirim (tanpa resi ditolak, dengan resi OK) → Selesai; order unpaid hanya bisa dibatalkan; batalkan → stok kembali |
| `rbac.spec.ts` | Owner membuat role terbatas + admin baru; login sebagai admin baru → menu terbatas, `/orders` menampilkan 403, tombol tambah produk tidak ada |
| `logging.spec.ts` | Setelah login & membuka 2 halaman, request `POST /api/logs` terkirim (tangkap dengan `page.waitForRequest`) dan body berisi `page.view` serta tidak berisi string password |

Semua data yang dibuat test memakai nama unik (`E2E <modul> ${Date.now()}`).

**Selesai jika:** `bun run --cwd apps/webadmin test:e2e` hijau dua kali berturut-turut (tanpa reset manual),
`bun run verify` hijau. Perbarui status 07 di `docs/instruksi/README.md` dan tulis `apps/webadmin/README.md`
(struktur, ENV, perintah, pola modul). Commit: `test(webadmin): e2e playwright`.

---

## 8. Di Luar Scope (JANGAN dikerjakan)

- Dashboard statistik (butuh endpoint baru) → 09.
- Modul di luar MVP (collection, diskon, POS, customer, CMS, karier, dll.) → 09.
- Dark mode toggle, i18n selain bahasa Indonesia.
- Unit test komponen (owner meminta e2e untuk frontend).
