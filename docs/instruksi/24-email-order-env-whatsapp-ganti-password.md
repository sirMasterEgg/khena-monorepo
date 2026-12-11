# 24 — Email Konfirmasi Order, Nomor WhatsApp Production, dan Ganti Password User

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **23** (port `Mailer` dengan driver `console`/`outbox`/`resend`/`mailtrap`,
  pola fire-and-forget + log `mail.send_failed` di [23 §2](23-email-resend-mailtrap.md#2-tahap-2--pemakaian-di-reset-password-dan-dokumentasi)).
- Pola yang dipakai ulang: checkout + token lacak guest [06](06-backend-checkout-order.md)
  (`application/order/checkout.use-case.ts`, `track-order.use-case.ts`), halaman akun + detail order webclient
  [17](17-webclient-identik.md) (`presentation/components/account/{account-page,order-detail}.tsx`), lupa password
  + e2e outbox [17 §4.1](17-webclient-identik.md#41-backend-lupa-password--mailer-k26)
  (`apps/webclient/e2e/password-reset.spec.ts`), divergensi/regresi parity
  [18 §1](18-storefront-jujur-katalog-data-situs.md#1-tahap-1--harness-parity-divergensi-dan-baseline-regresi),
  larangan data sensitif di log [00 §7.3](00-aturan-global.md#73-data-yang-dilarang-masuk-log), aksi frontend
  yang dicatat [00 §7.4](00-aturan-global.md#74-aksi-frontend-yang-wajib-dicatat).
- Referensi lama: website lama tidak mengirim email order dan tidak punya form ganti password; tidak ada yang
  disalin. Bagian baru di halaman akun adalah divergensi tampilan (K31).
- Keputusan owner: K10, K31, K35, K44, K45, **K46–K48** ([00 §13.3](00-aturan-global.md#133-keputusan-tambahan-2026-12-11-berlaku-untuk-instruksi-1827)).

## 0. Ringkasan

| # | Masalah sekarang | Sesudah | Tahap |
|---|---|---|---|
| 1 | Guest hanya bisa melihat order di perangkat yang sama: tautan `?token=` dikembalikan **sekali** ke browser (bookmark `localStorage`), tidak pernah dikirim ke pembeli | Setelah checkout online sukses, backend mengirim email konfirmasi berisi ringkasan, tautan bayar, dan **tautan lacak** `/account/orders/<invoice>?token=<token>` | 1–2 |
| 2 | `NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER` jatuh ke placeholder `62XXXXXXXXXX` diam-diam, termasuk di build production | `next build` (production) **gagal** dengan pesan jelas kalau nomor kosong/placeholder/tidak valid; development/test tetap boleh placeholder | 3 |
| 3 | User login tidak bisa mengganti password (hanya lewat lupa password) | Section **Change Password** di tab Profile `/account`; backend `/change-password` memakai aturan password yang sama dengan sign-up/reset | 4–5 |

Fakta kode yang sudah diverifikasi saat instruksi ini ditulis (cek ulang; kalau berbeda, berhenti dan tanya):

| Fakta | Lokasi |
|---|---|
| `trackingToken` plaintext dibuat sebelum transaksi, yang disimpan hanya `trackingTokenHash`; token dikembalikan di `CheckoutResultDto.trackingToken` | `apps/backend/src/application/order/checkout.use-case.ts` langkah 5 dan 7a |
| Kalau `payments.createPayment` gagal, order dibatalkan + stok dikembalikan lalu `PaymentProviderError` (502) | langkah 7b file yang sama |
| `CheckoutUseCase` hanya membuat order `channel: "online"`; POS/order sales/marketplace memakai use case lain | `pos-use-cases.ts`, `create-offline-order.ts`, `marketplace-use-cases.ts` |
| URL webclient di config backend: `config.appPublicUrl` (env `APP_PUBLIC_URL`, tanpa normalisasi trailing slash) | `apps/backend/src/infrastructure/config/env.ts` |
| `CheckoutUseCase` dibuat di **empat** tempat | `src/container.ts`, `tests/helpers/order-setup.ts`, `tests/helpers/test-container.ts`, `src/application/order/checkout.int.test.ts` |
| Belum ada fake `Mailer` di `tests/fakes/` | - |
| Halaman `/account/orders/[invoice]` tanpa `RequireAuth`, `OrderDetail` membaca `?token=` | `apps/webclient/src/app/account/orders/[invoice]/page.tsx`, `presentation/components/account/order-detail.tsx` |
| E2E webclient: backend `MAILER_DRIVER=outbox`, `APP_PUBLIC_URL` = URL webclient e2e (`http://localhost:3100`) | `apps/backend/.env.test`, `apps/webclient/playwright.config.ts` |
| Nomor WhatsApp hanya dipakai footer (server component), bukan checkout | `infrastructure/config/env.ts` → `container.server.ts` → `presentation/components/layout/footer.tsx` |
| Harness parity dan e2e webclient sama-sama menjalankan `bunx next dev` (`NODE_ENV=development`), parity mengisi `NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER=6281234567890` | `tools/visual-parity/playwright.config.ts`, `apps/webclient/playwright.config.ts` |
| `next typegen` (bagian `bun run typecheck`/`verify`) memuat `next.config.ts` dengan `PHASE_PRODUCTION_BUILD` dan `NODE_ENV` default `production` | `apps/webclient/node_modules/next/dist/cli/next-typegen.js`, `next/dist/bin/next` |
| Backend user sudah membuka `/change-password` (whitelist), tetapi hook **tidak** memvalidasi `newPassword` dengan `UserAccountPolicy` (hanya `/reset-password` dan sign-up); better-auth sendiri hanya memeriksa panjang 8–128 | `apps/backend/src/infrastructure/auth/user-auth.ts` |
| Port `UserAuthGateway.changePassword`, adapter `BetterAuthUserGateway.changePassword`, hook `useChangePassword` (`meta.action: "auth.change_password"`) **sudah ada** tetapi belum dipakai UI; `INVALID_PASSWORD` sudah dipetakan ke `invalid current password` → `Your current password is incorrect.` | `application/ports/user-auth-gateway.port.ts`, `infrastructure/auth/better-auth-user-gateway.ts`, `presentation/hooks/auth.ts`, `presentation/lib/error-message.ts` |
| Aturan password client ditulis **dua kali** (`PASSWORD_MESSAGE` + skema zod) | `presentation/components/account/account-drawer.tsx`, `reset-password-form.tsx` |
| better-auth `changePassword` dengan `revokeOtherSessions: true` menghapus semua sesi user lalu membuat sesi baru + cookie untuk perangkat yang sedang dipakai | `apps/backend/node_modules/better-auth/dist/api/routes/update-user.mjs` |

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K46:** setelah checkout **online** sukses (guest maupun user login), backend mengirim **email konfirmasi
  order** ke email pembeli lewat port `Mailer`. Isi (bahasa Inggris): nomor invoice, ringkasan item + total,
  tautan bayar Midtrans (kalau ada), dan tautan lacak `${APP_PUBLIC_URL}/account/orders/<invoice>?token=<token>`.
  Dikirim **setelah** transaksi commit, tidak di dalam `uow.run`, dan **tidak memblokir** respons checkout
  (fire-and-forget; gagal → log `mail.send_failed` tanpa alamat email, token, atau tautan). Token **tidak
  boleh** masuk log. POS, order sales, dan marketplace **tidak** mengirim email.
- **K47:** build production webclient **wajib** punya nomor WhatsApp asli. Saat `NODE_ENV=production`, nilai
  kosong, placeholder (`62XXXXXXXXXX`), atau tidak cocok `^62[0-9]{8,13}$` → `throw new Error(...)`. Development
  dan test tetap boleh placeholder.
- **K48:** user webclient yang login bisa ganti password dari tab Profile halaman akun: Current Password, New
  Password (aturan sama dengan sign-up), Confirm New Password; `revokeOtherSessions: true`; sukses → toast
  `Password updated.` dan form direset. Section ini hanya ada di app baru → `NEW_ONLY_SELECTORS` (K31) +
  baseline regresi.

### Asumsi (konfirmasi ke owner kalau ragu)

- Email dikirim **hanya** kalau pembuatan pembayaran sukses (langkah 7a). Kalau Midtrans gagal, order sudah
  dibatalkan, jadi tidak ada email.
- Teks email (subjek `Your Khena order <invoice>`, kalimat di §1.2) ditulis oleh instruksi ini; owner boleh
  menggantinya nanti tanpa mengubah alur. Tidak ada template bermerek (di luar scope 23).
- Selain aturan password client (K48), backend `/change-password` ikut memvalidasi `newPassword` dengan
  `UserAccountPolicy.validateNewPassword` (tahap 4), supaya aturan tidak bisa dilewati lewat API langsung.
  Ini sama dengan perlakuan `/reset-password` yang sudah ada.

---

## 1. Tahap 1 — Backend: email konfirmasi order (K46)

### 1.1 Fake untuk test

`apps/backend/tests/fakes/in-memory-mailer.ts` (baru):

```ts
import type { Mailer, MailMessage } from "../../src/application/ports/mailer.port";

export class InMemoryMailer implements Mailer {
  readonly sent: MailMessage[] = [];
  /** Isi untuk mensimulasikan penyedia email gagal. */
  failWith: Error | null = null;

  async send(message: MailMessage): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.sent.push(message);
  }
}
```

### 1.2 Pembentuk isi email `application/order/order-confirmation-email.ts` (baru)

Fungsi **murni** (tanpa I/O, tanpa paket npm; `Intl` boleh karena global bahasa). Ekspor:

```ts
import type { MailMessage } from "../ports/mailer.port";

export interface OrderConfirmationEmailInput {
  to: string;
  buyerName: string;
  invoiceNumber: string;
  items: { productName: string; colorName: string | null; quantity: number; lineTotal: number }[];
  subtotal: number;
  shippingAmount: number;
  discountAmount: number;
  total: number;
  /** URL Snap Midtrans; null → baris bayar tidak ditulis. */
  paymentUrl: string | null;
  paymentExpiresAt: Date;
  trackUrl: string;
}

/** `${storefrontUrl}/account/orders/<invoice>?token=<token>`; invoice dan token di-encode. */
export function orderTrackUrl(storefrontUrl: string, invoiceNumber: string, token: string): string;

export function buildOrderConfirmationEmail(input: OrderConfirmationEmailInput): MailMessage;
```

Aturan:

- `orderTrackUrl`: buang trailing slash `storefrontUrl` (`replace(/\/+$/, "")`), `encodeURIComponent` untuk
  invoice dan token.
- Rupiah: `new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 })`
  (00 §9). Batas waktu bayar: `new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", dateStyle: "long",
  timeStyle: "short" })` + akhiran ` WIB`.
- `subject`: `Your Khena order <invoice>`.
- `text` (urutan dan kalimat persis; baris dalam `[...]` hanya ditulis kalau syaratnya terpenuhi):
  ```
  Hi <buyerName>,

  Thank you for shopping with Khena. We have received your order <invoice>.

  - <productName>[ (<colorName>)] x <quantity>: <lineTotal>
  ...
  Subtotal: <subtotal>
  Shipping: <shippingAmount>
  [Discount: -<discountAmount>]          (kalau discountAmount > 0)
  Total: <total>

  [Complete your payment before <paymentExpiresAt>:
  <paymentUrl>
  ]                                      (kalau paymentUrl tidak null)
  Track your order from any device:
  <trackUrl>

  Keep this email private. Anyone with the tracking link can see the status of this order.

  Khena
  ```
- `html`: isi yang sama dalam paragraf + daftar `<ul>` + tautan `<a href="...">`. **Semua** nilai dinamis
  (nama, produk, warna, URL) di-escape (`&`, `<`, `>`, `"`, `'`) lewat fungsi `escapeHtml` lokal di file ini.
  Nama produk berasal dari data admin dan nama pembeli dari form publik: tanpa escape, email bisa disisipi HTML.
- Jangan menulis alamat, telepon, atau catatan pengiriman ke email (cukup ringkasan order).

Test `order-confirmation-email.test.ts`:

- `orderTrackUrl("http://localhost:3100/", "WEB-202612-0001", "a_b-c")` →
  `http://localhost:3100/account/orders/WEB-202612-0001?token=a_b-c`; token berisi karakter khusus ter-encode.
- `text` memuat invoice, setiap item, total (`/Rp\s?1\.539\.000/`; `\s` karena `Intl` id-ID memakai spasi
  tak-putus), tautan bayar, tautan lacak; tanpa baris `Discount` kalau diskon 0, dengan baris `Discount: -...`
  kalau ada.
- `paymentUrl: null` → tidak ada kalimat `Complete your payment`.
- `paymentExpiresAt = 2026-12-10T10:00:00Z` → teks memuat `10 December 2026` dan `17:00 WIB`.
- `buyerName = '<b>Budi</b> & "Co"'` → `html` memuat `&lt;b&gt;Budi&lt;/b&gt; &amp; &quot;Co&quot;`, tidak memuat `<b>Budi`.

### 1.3 Pemakaian di `CheckoutUseCase`

1. Tambah deps: `mailer: Mailer` dan `storefrontUrl: string` (origin webclient tanpa trailing slash).
2. Tambah method privat yang **tidak pernah melempar**:

   ```ts
   /**
    * Fire-and-forget (K46): order sudah tersimpan dan pembayaran sudah dibuat, jadi kegagalan email tidak
    * boleh menggagalkan checkout. Badan fungsi async berjalan sinkron sampai `await` pertama, sehingga
    * `mailer.send` sudah dipanggil sebelum `execute` mengembalikan hasil.
    * JANGAN mencatat alamat email, token, atau tautan (00 §7.3).
    */
   private async sendConfirmationEmail(
     input: OrderConfirmationEmailInput,
     meta: { orderId: string; requestId: string },
   ): Promise<void> {
     try {
       await this.deps.mailer.send(buildOrderConfirmationEmail(input));
     } catch (error) {
       this.deps.logger.error(
         {
           type: "system",
           event: "mail.send_failed",
           mail: "order_confirmation",
           entityId: meta.orderId,
           requestId: meta.requestId,
           ...mailFailureFields(error),
         },
         "order confirmation email failed",
       );
     }
   }
   ```

3. `mailFailureFields(error: unknown): { errorName: string; provider?: string; status?: number }` — fungsi
   kecil di `application/shared/mail-failure.ts` (baru). Application **tidak boleh** import `MailDeliveryError`
   dari infrastructure (00 §3.1), jadi baca `provider`/`status` secara struktural (`typeof error === "object"
   && error !== null && "provider" in error && typeof error.provider === "string"`, dst.). `errorName` =
   `error instanceof Error ? error.name : "unknown"`. **Jangan** sertakan `error.message`. Test singkat di
   sebelahnya (objek dengan `provider`/`status`, `Error` biasa, nilai non-objek).
4. Di langkah **7a**, **setelah** `uow.run(... orders.update(... paymentUrl ...))` selesai dan **sebelum**
   `return`, panggil:

   ```ts
   void this.sendConfirmationEmail(
     {
       to: email,
       buyerName: order.buyerName,
       invoiceNumber: order.invoiceNumber,
       items: lines.map((l) => ({
         productName: l.productName,
         colorName: l.colorName,
         quantity: l.quantity,
         lineTotal: l.unitPrice * l.quantity,
       })),
       subtotal,
       shippingAmount: rate.price,
       discountAmount: order.discountAmount,
       total: order.total,
       paymentUrl: payment.redirectUrl,
       paymentExpiresAt: expiresAt,
       trackUrl: orderTrackUrl(this.deps.storefrontUrl, order.invoiceNumber, trackingToken),
     },
     { orderId: order.id, requestId: ctx.requestId },
   );
   ```

   - **Tidak** di dalam callback `uow.run` dan **tidak** di-`await`.
   - Karena method tidak pernah melempar, posisinya di dalam blok `try` langkah 6–7a tidak bisa memicu
     pembatalan order di `catch`. Tulis komentar singkat yang menjelaskan ini.
   - Langkah 7b (pembayaran gagal) dan semua `throw` sebelumnya **tidak** mengirim email.
5. Wiring — perbarui **keempat** tempat pembuatan `CheckoutUseCase` (tabel fakta di §0):
   - `container.ts`: `mailer` (variabel yang sudah dibuat untuk `createUserAuth`, hasil `createMailer` dari 23)
     dan `storefrontUrl: config.appPublicUrl.replace(/\/+$/, "")`. Pastikan `mailer` dideklarasikan sebelum
     objek `useCases` (sekarang sudah begitu).
   - `tests/helpers/order-setup.ts` dan `tests/helpers/test-container.ts`: `new InMemoryMailer()`,
     `storefrontUrl: "http://localhost:3100"`. `setupOrders()` mengembalikan juga `mailer` (dan `logger` kalau
     belum terekspos lewat `...catalog`).
   - `checkout.int.test.ts`: `new InMemoryMailer()` + `storefrontUrl` yang sama.
6. **Tidak** menambah `mailer` ke use case POS/order sales/marketplace.

### 1.4 Test `checkout.use-case.test.ts`

Untuk menunggu `.catch` yang berjalan di microtask, pakai `await new Promise((resolve) => setImmediate(resolve))`
(bukan timer nyata).

- Guest sukses → `mailer.sent.length === 1`; `to` = email lowercase; `subject` memuat invoice; `text` memuat
  `http://localhost:3100/account/orders/WEB-202612-0001?token=` + `result.trackingToken` dan `result.redirectUrl`.
- User login sukses → satu email ke email pembeli dari input.
- Stok kurang (pemeriksaan awal), stok berubah di dalam transaksi, ongkir gagal, pembayaran gagal (7b) →
  `mailer.sent` kosong.
- `mailer.failWith = Object.assign(new Error("boom"), { provider: "resend", status: 500 })` → `execute` tetap
  resolve dengan hasil normal; order tetap `pending` (tidak dibatalkan); setelah flush, logger berisi tepat satu
  entri `level: "error"`, `event: "mail.send_failed"`, `provider: "resend"`, `status: 500`, `entityId` = id order.
- Kerahasiaan: `JSON.stringify(logger.logged)` **tidak** memuat `result.trackingToken`, email pembeli,
  `?token=`, maupun `boom`.
- Test yang sudah ada tetap hijau tanpa diubah maknanya.

**Selesai jika:** `bun run check` dan `bun run verify` hijau; `bun run --cwd apps/backend test:integration`
hijau (butuh `bun run db:up`; `checkout.int.test.ts` ikut di dalamnya). Tidak ada migrasi. Commit: `feat(backend): email konfirmasi order berisi tautan lacak`.

---

## 2. Tahap 2 — E2E: tautan lacak dari email (K46)

1. Pindahkan helper outbox dari `apps/webclient/e2e/password-reset.spec.ts` ke `apps/webclient/e2e/helpers/mail.ts`
   (helper tersebut sudah menunggu file muncul sejak 23 §2 butir 2). Bentuk yang disarankan:

   ```ts
   /** Email terbaru ke `to` yang cocok `match`, menunggu sampai `timeoutMs` (pengiriman tidak di-await backend). */
   export async function waitForMail(
     to: string,
     match: (mail: OutboxMail) => boolean = () => true,
     timeoutMs = 15_000,
   ): Promise<OutboxMail>;
   ```

   `password-reset.spec.ts` memakai helper ini; perilakunya tidak berubah (test tidak boleh menjadi lebih longgar).
2. `apps/webclient/e2e/order-email.spec.ts` (baru):
   - **Guest:** checkout lewat UI seperti `checkout-guest.spec.ts` (`addToCart` → `fillCheckoutDetails` →
     `reviewOrder` → `Continue to Payment` → `waitForURL(/\/checkout\/finish\?order_id=/)`), ambil invoice dari URL.
   - `waitForMail(buyer.email, (m) => m.subject === \`Your Khena order ${invoice}\`)`; ambil tautan lacak dengan
     regex `/https?:\/\/\S+\/account\/orders\/\S+\?token=\S+/` dari `text`. Pastikan tautan diawali URL webclient
     e2e (`http://localhost:${process.env.E2E_APP_PORT ?? "3100"}`).
   - Buka tautan di **context browser baru** (`await browser.newContext()`, tanpa `localStorage` dan tanpa cookie):
     heading level 1 = invoice, `getByTestId("order-status")` = `Pending`, `Kursi Gamma` tampil,
     `getByTestId("shipping-address")` count 0. Pastikan `localStorage.getItem("khena.orders.v1")` di context baru
     `null` (bukti halaman terbuka karena token, bukan bookmark).
   - Tautan yang token-nya diubah satu karakter → heading `Order not found` (pola `orders.spec.ts`).
   - **User login:** `signUp`, checkout lewat UI, satu email terkirim ke email user dengan tautan lacak yang
     membuka detail order di context baru.
3. Jangan mencetak isi email/token ke output test (`console.log` dilarang di spec juga).

**Selesai jika:** `bun run verify` hijau; `bun run --cwd apps/webclient test:e2e -- order-email password-reset
checkout-guest` hijau. Commit: `test(webclient): e2e tautan lacak dari email konfirmasi order`.

---

## 3. Tahap 3 — Webclient: nomor WhatsApp wajib di build production (K47)

Baca dulu `apps/webclient/AGENTS.md` dan `apps/webclient/node_modules/next/dist/docs/app/guides/environment-variables.md`
(kalau berpindah setelah upgrade Next, cari `environment-variables.md` di bawah `node_modules/next/dist/docs/`).
Fakta yang dipakai dari dokumen itu:

- `next build` (dan semua perintah selain `next dev`) men-set `NODE_ENV=production` kalau belum di-set;
  `next dev` men-set `development`.
- Referensi **literal** `process.env.NEXT_PUBLIC_*` di-inline saat `next build` dengan nilai dari environment
  build; setelah build, nilainya beku (mengubah env saat `next start` tidak berpengaruh). Jadi pemeriksaan harus
  terjadi **saat build**.
- Urutan sumber env: `process.env` → `.env.$(NODE_ENV).local` → `.env.local` → `.env.$(NODE_ENV)` → `.env`.

### 3.1 Perubahan `src/infrastructure/config/env.ts`

```ts
const WHATSAPP_PLACEHOLDER = "62XXXXXXXXXX";
const WHATSAPP_NUMBER = /^62[0-9]{8,13}$/;

/**
 * Nomor WhatsApp toko di footer (K35, K47). NEXT_PUBLIC_* dan NODE_ENV di-inline saat `next build`, jadi
 * placeholder di production harus menggagalkan build, bukan diam-diam tampil ke pembeli.
 * Development/test boleh placeholder supaya `next dev`, e2e, dan parity tetap jalan tanpa nomor asli.
 */
function whatsappOrderNumber(value: string | undefined): string {
  if (process.env.NODE_ENV !== "production") return value || WHATSAPP_PLACEHOLDER;
  if (!value || !WHATSAPP_NUMBER.test(value)) {
    throw new Error(
      "NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER must be a real WhatsApp number (62 followed by 8-13 digits, not the 62XXXXXXXXXX placeholder) when NODE_ENV=production",
    );
  }
  return value;
}
```

- Field `env`: `whatsappOrderNumber: whatsappOrderNumber(process.env.NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER)` —
  argumen **harus** ditulis literal seperti ini supaya di-inline. Hapus `?? "62XXXXXXXXXX"`.
- Ganti komentar basi `Nomor WhatsApp tujuan fallback checkout ...` dengan
  `Nomor WhatsApp toko (62xxxxxxxxxx), dipakai tautan wa.me di footer.`
- Pesan error **tidak** memuat nilai env (tidak perlu, dan mencegah kebiasaan mencetak env).
- **Jangan** menaruh pemeriksaan ini di `next.config.ts`: `next typegen` (bagian `bun run typecheck` di
  `bun run verify`) memuat `next.config.ts` dengan `NODE_ENV=production`, sehingga `verify` lokal (yang `.env`-nya
  placeholder) akan ikut gagal.

### 3.2 `.env.example` webclient

```
# Nomor WhatsApp toko untuk tautan wa.me di footer: 62 diikuti 8-13 digit, tanpa spasi/tanda.
# Dibaca dan di-inline saat `next build`: build production GAGAL kalau kosong/placeholder (K47).
# `next dev`, e2e, dan parity boleh memakai placeholder.
NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER=62XXXXXXXXXX
```

Kalau `apps/webclient/README.md` (atau README root) punya tabel env webclient, tambahkan kalimat yang sama.

### 3.3 Verifikasi (hentikan `bun run dev` dulu; jalankan langsung di app, bukan lewat turbo)

1. Harness tidak terpengaruh — sudah diverifikasi saat menulis instruksi, cek ulang: `tools/visual-parity/playwright.config.ts`
   dan `apps/webclient/playwright.config.ts` menjalankan `bunx next dev` (bukan `next build`/`next start`), jadi
   `NODE_ENV=development`. Kalau salah satunya ternyata memakai `next build`/`next start`, berhenti dan tanya.
2. Build gagal dengan placeholder:
   `NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER=62XXXXXXXXXX bun run --cwd apps/webclient build` → exit code bukan 0 dan
   output memuat `NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER must be a real WhatsApp number` (biasanya di fase
   "Collecting page data" atau prerender, karena footer ada di root layout). Ulangi dengan nilai kosong
   (`NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER=`) dan `6281234` (terlalu pendek).
3. Build lolos pemeriksaan dengan nomor valid: `NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER=6281234567890 bun run --cwd apps/webclient build`
   → tidak ada pesan WhatsApp. Kalau build gagal karena hal lain yang **tidak** berhubungan (mis. backend tidak
   jalan saat prerender), catat di body commit dan laporkan ke owner; jangan memperbaikinya di tahap ini.
4. **Kalau langkah 2 ternyata build SUKSES** (modul `env.ts` tidak dievaluasi saat build), berhenti dan tanya:
   ```
   [TANYA] 24/3
   Konteks : validasi NEXT_PUBLIC_WHATSAPP_ORDER_NUMBER di env.ts
   Masalah : next build dengan placeholder tetap sukses; env.ts tidak dievaluasi saat build
   Opsi    : A) validasi di src/instrumentation.ts register() → gagal saat `next start`, bukan saat build
             B) script prebuild terpisah yang memeriksa env sebelum `next build`
   Saran   : B, supaya kegagalan tetap terjadi saat build sesuai K47
   ```
5. `bun run verify` hijau dengan `.env` lokal yang masih placeholder (membuktikan typecheck tidak terpengaruh);
   `bun run --cwd apps/webclient test:e2e -- info` hijau; `bun run parity -- --grep "shell"` hijau (footer tidak
   berubah). Hasil `next build` di `.next/` tidak perlu dihapus (di-gitignore); jangan commit isinya.

**Selesai jika:** semua butir 3.3 terpenuhi. Kembalikan PNG baseline parity yang ikut ditulis ulang
(`git checkout -- tools/visual-parity/__screenshots__`, lihat [18 §1](18-storefront-jujur-katalog-data-situs.md#1-tahap-1--harness-parity-divergensi-dan-baseline-regresi)).
Commit: `fix(webclient): nomor whatsapp wajib diisi di build production`.

---

## 4. Tahap 4 — Backend: aturan password berlaku di `/change-password` (K48)

1. `apps/backend/src/infrastructure/auth/user-auth.ts`, `hooks.before`: tambah cabang `/change-password` yang
   memvalidasi `newPassword` persis seperti cabang `/reset-password`:

   ```ts
   if (ctx.path === "/reset-password" || ctx.path === "/change-password") {
     const body = ctx.body as { newPassword?: unknown } | undefined;
     try {
       policy.validateNewPassword(body?.newPassword);
     } catch (error) {
       toApiError(error);
     }
   }
   ```

   Perbarui doc comment `validateNewPassword` di `application/account/user-account.policy.ts`
   (`saat reset` → `saat reset dan ganti password`). Jangan mengubah aturannya.
2. `presentation/http/auth/better-auth.routes.ts` sudah mencatat actor untuk `/change-password` (`ACTOR_PATHS`)
   dan **tidak** membaca body request ke log; pastikan tetap begitu (password tidak boleh masuk log).
3. E2E API (backend user diuji lewat e2e webclient, karena hook better-auth butuh DB): buat
   `apps/webclient/e2e/account-password.spec.ts` dengan test pertama:
   - `signUp` user baru, lalu `page.request.post(\`${API}/auth/change-password\`, { data: { currentPassword,
     newPassword: "hanyahuruf", revokeOtherSessions: true }, headers: { origin: APP_URL } })` (cookie sesi ikut dari
     context; `origin` wajib karena `trustedOrigins` better-auth) → status 400, body `message` =
     `password must be 8-128 characters and contain letters and numbers`.
   - Sign in dengan password **lama** masih berhasil (password tidak berubah).

**Selesai jika:** `bun run verify` hijau; `bun run --cwd apps/webclient test:e2e -- account-password` hijau.
Commit: `fix(backend): aturan password baru berlaku di change-password`.

---

## 5. Tahap 5 — Webclient: section Change Password di halaman akun (K48)

### 5.1 Aturan password di satu modul

`src/presentation/lib/password-rules.ts` (baru):

```ts
import { z } from "zod";

// Wajib identik dengan UserAccountPolicy backend (8-128 karakter, huruf dan angka) supaya user tidak lolos
// di client lalu ditolak server dengan kalimat yang berbeda.
export const PASSWORD_MESSAGE =
  "password must be at least 8 characters and contain a letter and a number";

export const passwordSchema = z
  .string()
  .min(8, PASSWORD_MESSAGE)
  .max(128, PASSWORD_MESSAGE)
  .regex(/[a-zA-Z]/, PASSWORD_MESSAGE)
  .regex(/[0-9]/, PASSWORD_MESSAGE);
```

`account-drawer.tsx` dan `reset-password-form.tsx` memakai modul ini; hapus konstanta/skema lokalnya. Teks dan
perilaku validasi tidak berubah (parity drawer/reset harus tetap hijau).

### 5.2 Auth provider

`presentation/providers/auth-provider.tsx`: tambah `changePassword(input: { currentPassword: string;
newPassword: string }): Promise<AuthResult>` memakai `useChangePassword()` yang sudah ada dengan
`revokeOtherSessions: true`, pola sama dengan `updateProfile` (try/catch → `{ ok: false, message: errorMessage(error) }`).
Log aksi frontend sudah otomatis lewat `meta.action: "auth.change_password"` (`.success`/`.failure`, 00 §7.4);
jangan menambah log manual, dan jangan memasukkan password ke `context` log.

### 5.3 Komponen `presentation/components/account/change-password-form.tsx` (baru)

- `"use client"`, react-hook-form + `zodResolver`, skema:

  ```ts
  const schema = z
    .object({
      currentPassword: z.string().min(1, "Enter your current password"),
      newPassword: passwordSchema,
      confirmPassword: z.string().min(1, "Confirm your new password"),
    })
    .refine((v) => v.newPassword === v.confirmPassword, {
      message: "Passwords do not match",
      path: ["confirmPassword"],
    });
  ```

- Markup (gaya sama dengan form Details di `account-page.tsx`):

  ```tsx
  <section data-testid="account-change-password" className="mt-10">
    <h2 className="text-xs uppercase tracking-label text-muted">Change Password</h2>
    <form noValidate className="mt-4 space-y-6" onSubmit={...}>
      <FormField label="Current Password" type="password" autoComplete="current-password" {...} />
      <FormField label="New Password" type="password" autoComplete="new-password" {...} />
      <FormField label="Confirm New Password" type="password" autoComplete="new-password" {...} />
      {formError ? <p className="text-xs text-danger">{formError}</p> : null}
      <Button type="submit" variant="dark" disabled={form.formState.isSubmitting}>Update Password</Button>
    </form>
  </section>
  ```

- Sukses → `toast("Password updated.")`, `form.reset({ currentPassword: "", newPassword: "", confirmPassword: "" })`,
  hapus `formError`. User tetap login di perangkat ini (better-auth membuat sesi baru); sesi di perangkat lain
  keluar.
- Gagal → `formError = result.message`; isian **tidak** direset. Pesan yang diharapkan: current password salah →
  `Your current password is incorrect.` (sudah ada di `error-message.ts`); password lemah dari backend →
  `Password must be at least 8 characters and contain a letter and a number.`; sesi habis →
  `Your session has expired. Please sign in again.` Kalau salah satu pesan ini tidak muncul seperti itu, perbaiki
  pemetaannya di `better-auth-user-gateway.ts`/`error-message.ts`, jangan menulis teks di komponen.

### 5.4 Pasang di `account-page.tsx`

Di kolom kiri tab Profile: **setelah** `</form>` Details dan **sebelum** tombol `Sign Out`, render
`<ChangePasswordForm />`. Tombol Sign Out tetap `mt-10`. Dengan begitu, saat section disembunyikan parity
(`display:none`), susunan kolom kiri sama persis dengan app lama.

### 5.5 Parity (K31)

1. `tools/visual-parity/helpers/divergences.ts`, `NEW_ONLY_SELECTORS`: tambah
   `{ decision: "K48", selector: '[data-testid="account-change-password"]' }`. Spec parity
   `account page profile tab` tetap dibanding ke app lama dan harus lulus tanpa mengubah spec-nya.
2. `tools/visual-parity/specs/webclient/account-password.regression.ts` (baru), skenario `wc-account-user`:
   - `account page change password section`: buka `/account`, tunggu heading nama user, screenshot
     `account-change-password.png` (`fullPage: true`).
   - `account page change password validation`: klik `Update Password` tanpa isi → tiga pesan validasi tampil,
     screenshot `account-change-password-validation.png`.
   - `NEW_ONLY_CSS` juga menyembunyikan section di target `new`. Ikuti cara spec regresi lain yang menampilkan
     elemen `NEW_ONLY_SELECTORS` (cek `specs/webadmin/pages-catalogue.regression.ts` dari 18 §5). Kalau belum ada
     pola, tambahkan setelah `stabilize(page)`:
     `await page.addStyleTag({ content: '[data-testid="account-change-password"]{display:block!important}' })`
     (selector sama spesifisitasnya dan ditulis belakangan, jadi menang).
   - Kalau mock API parity perlu respons tambahan, tambahkan di fixture skenario `wc-account-user` (`fixtures/new/`).
3. Buat baseline dengan `bun run parity:update-regression -- --grep "change password"`, **buka setiap PNG baru**
   (tool Read) dan pastikan section terlihat dengan tiga field + tombol (dan pesan validasi di PNG kedua).
   Sebutkan nama PNG di body commit.

### 5.6 E2E `apps/webclient/e2e/account-password.spec.ts` (lanjutan file dari tahap 4)

Selector field memakai `getByLabel("New Password", { exact: true })` dan `getByLabel("Confirm New Password")`
(tanpa `exact`, `"New Password"` juga cocok dengan `"Confirm New Password"`). Sign in ulang dilakukan dari `/`
(drawer akun), bukan di `/account`, supaya label `Password` di drawer tidak bentrok dengan field section ini.

- **Sukses:** `signUp` → `/account` → isi Current `abcd1234`, New `baru12345`, Confirm `baru12345` →
  `Update Password` → toast `Password updated.` dan ketiga field kosong. Sign Out → buka `/` → drawer akun:
  password lama → `Invalid login — check your email and password and try again.`; password baru →
  `Signed in successfully.`
- **Sesi lain dicabut:** sebelum ganti password, context kedua (`browser.newContext()`) sign in lewat
  `request.post(\`${API}/auth/sign-in/email\`, { data: { email, password }, headers: { origin: APP_URL } })`;
  setelah ganti password di context pertama, context kedua membuka `/account` → heading `Sign in to continue`.
  Context pertama tetap login (reload `/account` → heading nama user).
- **Current password salah:** isi Current `salah12345` → `Your current password is incorrect.` tampil, user tetap
  di `/account`, isian New tidak dikosongkan.
- **Validasi client:** Confirm berbeda → `Passwords do not match`; New `hanyahuruf` → pesan `PASSWORD_MESSAGE`;
  tidak ada request ke `/api/auth/change-password` (cek dengan `page.on("request")`).
- Jalankan juga `auth.spec.ts` dan `password-reset.spec.ts`: selector `getByLabel(...)` lama tidak boleh menjadi
  ambigu karena label baru. Kalau ambigu, perbaiki selector test (tambah `exact: true`), bukan label UI.

**Selesai jika:** `bun run check` dan `bun run verify` hijau; `bun run --cwd apps/webclient test:e2e` (penuh)
hijau; `bun run parity -- --grep "account|change password"` hijau (parity `account page profile tab` + dua
regresi baru). Kembalikan PNG baseline app lama yang ikut ditulis ulang dengan
`git checkout -- tools/visual-parity/__screenshots__` (PNG regresi baru di `__screenshots__/regression/` **tetap**
di-commit). Perbarui status 24 di [README](README.md). Commit: `feat(webclient): ganti password dari halaman akun`.

## 6. Checklist pengujian manual

- [ ] Development (`MAILER_DRIVER=console`): checkout guest → email konfirmasi tercetak di terminal backend
      berisi tautan lacak; tautan dibuka di jendela incognito → detail order tampil tanpa alamat.
- [ ] Log backend (`apps/backend/logs/`) setelah checkout tidak memuat token lacak maupun `?token=`.
- [ ] `MAILER_DRIVER=resend` dengan kunci salah → checkout tetap sukses, log berisi `mail.send_failed`
      (`mail: "order_confirmation"`) tanpa alamat email.
- [ ] Order POS / order sales / marketplace dibuat dari webadmin → tidak ada email.
- [ ] `next build` dengan `.env` placeholder gagal dengan pesan WhatsApp; dengan nomor asli lolos, footer
      menautkan `https://wa.me/<nomor>`.
- [ ] Ganti password di `/account` → login di browser lain ikut keluar; password baru dipakai sign in.

## 7. Di Luar Scope (JANGAN dikerjakan)

- Email status order lain (dibayar, dikirim, dibatalkan), email untuk admin, template email bermerek.
- Kirim ulang email konfirmasi / form "kirim ulang tautan lacak" untuk guest.
- Masa berlaku atau rotasi token lacak.
- Antrean/retry email (09, operasional).
- Ganti email akun, verifikasi email, "set password" untuk akun tanpa password.
- Nomor WhatsApp di CMS/Settings (K35: tetap env).
