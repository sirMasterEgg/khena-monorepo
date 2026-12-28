# 29 — Cloudflare Turnstile di Form Webclient dan Login Webadmin

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **28**.
- Pola yang dipakai ulang:
  - port + adapter `fetch` tanpa SDK dan `fetchFn` yang bisa diganti di test: [23](23-email-resend-mailtrap.md);
  - build production gagal kalau env placeholder (K47): [24](24-email-order-env-whatsapp-ganti-password.md);
  - endpoint form publik (rate limit per IP + actor guest, sekarang di `admitPublicForm`): [16](16-cms-karier-pesan-dashboard.md);
  - whitelist endpoint better-auth di `user-auth.ts`: [04](04-backend-auth-rbac.md).
- Rate limit, CSRF, CORS, dan validasi yang sudah ada **tetap berlaku**. Turnstile adalah lapisan tambahan.
- Sebelum tahap 2, baca `apps/webclient/AGENTS.md`.
- Keputusan owner: **K62–K66** ([00 §13.6](00-aturan-global.md#136-keputusan-tambahan-2026-12-28-berlaku-untuk-instruksi-29)).

## 0. Ringkasan

Tujuan: form storefront hanya bisa dikirim dari browser manusia. Webclient meminta token ke Cloudflare tepat sebelum
mengirim form, lalu backend memeriksa token itu ke Cloudflare sebelum memproses request.

```mermaid
sequenceDiagram
  participant P as Pembeli
  participant W as Webclient
  participant C as Cloudflare
  participant B as Backend
  P->>W: Klik tombol kirim (form lolos validasi)
  W->>C: turnstile.execute()
  C-->>W: token (sekali pakai, 5 menit)
  W->>B: request + header X-Captcha-Response
  B->>C: siteverify(secret, token)
  C-->>B: success / error-codes
  B-->>W: hasil, 403 CAPTCHA_FAILED, atau 503 CAPTCHA_UNAVAILABLE
```

| Form | Komponen (`apps/webclient/src/presentation/components/`) | `action` | Endpoint (`/api`) |
|---|---|---|---|
| Kontak | `contact/contact-form.tsx` | `contact` | `POST /inquiries` |
| Lamaran kerja | `info/career-application-form.tsx` | `career_application` | `POST /careers/apply` |
| Permintaan katalog | `info/catalogue-lead-form.tsx` | `catalogue_lead` | `POST /leads` |
| Newsletter (footer) | `layout/newsletter-form.tsx` | `newsletter` | `POST /newsletter/subscribe` |
| Sign in | `account/account-drawer.tsx` | `sign_in` | `POST /auth/sign-in/email` |
| Create account | `account/account-drawer.tsx` | `sign_up` | `POST /auth/sign-up/email` |
| Lupa password | `account/forgot-password-form.tsx` | `password_reset` | `POST /auth/request-password-reset` |
| Checkout, hanya tombol buat order | `checkout/checkout-flow.tsx` | `checkout` | `POST /checkout` |
| Login webadmin ([Tahap 4](#4-tahap-4--login-webadmin)) | `apps/webadmin/src/presentation/pages/login/SignInPage.tsx` | `admin_sign_in` | `POST /admin/auth/sign-in/email` |

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K62:** Turnstile dipasang di delapan form storefront di atas. Form lain tidak (lihat §7).
- **K63:** tampilan **muncul bila perlu**: widget mode *Managed* dengan `appearance: "interaction-only"`. Pengunjung biasa
  tidak melihat apa pun; kotak centang hanya muncul di atas tombol kalau Cloudflare ragu.
- **K64:** kalau Cloudflare tidak bisa dihubungi, request **ditolak** dan form menampilkan pesan coba lagi. **Jangan**
  membuat jalan pintas yang meloloskan request.
- **K65:** kunci asli dibuat owner ([Tahap 5](#5-tahap-5--deploy-dan-dokumentasi)). Development, test, dan e2e memakai kunci uji
  resmi Cloudflare. Jangan meminta kunci asli di chat dan jangan menulisnya di repo, log, atau commit.

- **K66:** login webadmin juga memakai Turnstile, dengan aturan yang sama (K63–K65). Konsekuensinya: selama Cloudflare tidak bisa
  dihubungi, admin tidak bisa login. Admin yang sudah login tidak terpengaruh.

### Fakta yang sudah diverifikasi (2026-12-28, jangan diulang)

Blok kode yang ditulis sebagai file utuh **disalin apa adanya**. Seluruh kode di instruksi ini sudah dijalankan di prototipe: test backend, e2e webclient dan webadmin, serta parity akun, info, dan checkout.

- Kunci uji Cloudflare (publik, boleh ditulis di repo):

  | | Selalu lolos | Selalu gagal | Lainnya |
  |---|---|---|---|
  | Site key | `1x00000000000000000000AA` | `2x00000000000000000000AB` | `3x00000000000000000000FF` = paksa kotak interaktif |
  | Secret | `1x0000000000000000000000000000000AA` | `2x0000000000000000000000000000000AA` | `3x0000000000000000000000000000000AA` = token sudah dipakai |

- Secret uji "selalu lolos" menerima **token apa pun** asal tidak kosong. Karena itu test yang memanggil API langsung cukup
  mengirim header dengan nilai bebas, dan karena itu pula kunci uji **harus ditolak di production**.
- Secret yang salah dijawab HTTP **400** `invalid-input-secret`. Itu salah konfigurasi, bukan pengunjung yang ditolak:
  petakan ke `CAPTCHA_UNAVAILABLE`.
- Jawaban siteverify dari kunci uji tidak memuat `action` dan hostname-nya `example.com`. **Jangan** memeriksa keduanya di
  backend; pembatasan domain dilakukan di dashboard Cloudflare.
- Token hanya berlaku satu kali. Setiap pengiriman, termasuk percobaan ulang setelah error, butuh token baru.
- Verifikasi menambah ±1,7 detik per pengiriman form (kunci uji, Chromium headless).
- Selama tidak interaktif, tinggi container widget 0 px. Saat interaktif ±69 px dengan lebar minimum 300 px; di layar
  320 px ukuran `flexible` terpotong, jadi kode memakai `compact`.
- Kalau script termuat tetapi challenge-nya diblokir, Turnstile **tidak memanggil callback apa pun**. Tanpa batas waktu
  sendiri, form menggantung selamanya. Batas 15 detik di kode menangani ini dan berhenti saat kotak interaktif muncul.
- Widget harus dilepas **sebelum** elemennya dibuang React. Dengan `useEffect` terlambat (muncul peringatan
  `Cannot find Widget`), sehingga hook memakai callback ref.
- Turnstile menolak jam browser yang dibekukan (`error 200100`). Harness parity membekukan jam, jadi harness memakai script
  pengganti.
- `ctx.path` di hook better-auth adalah route yang cocok, bukan URL mentah.

### Asumsi (konfirmasi ke owner kalau ragu)

- Build webclient dan start backend di production **gagal** kalau kunci kosong atau kunci uji (mengikuti K47), supaya
  proteksi tidak mati diam-diam.
- IP pengunjung **tidak** dikirim ke siteverify (parameter `remoteip` opsional).
- Teks halaman Privacy tidak diubah. Menyebut Turnstile di sana disarankan, tetapi teksnya keputusan owner.

---

## 1. Tahap 1 — Backend: verifier, config, CORS (belum menolak request)

Di tahap ini belum ada endpoint yang memeriksa token, jadi webclient lama tetap jalan.

1. **`packages/shared`**
   - File baru `src/captcha.ts`, lalu ekspor dari `src/index.ts`:

     ```ts
     /** Header token captcha dari webclient ke backend (K62). Harus ada di `allowedHeaders` CORS. */
     export const CAPTCHA_TOKEN_HEADER = "X-Captcha-Response";
     ```

   - `src/envelope.ts`: tambahkan `"CAPTCHA_FAILED"` dan `"CAPTCHA_UNAVAILABLE"` ke `ERROR_CODES`.
2. **Error domain**, `apps/backend/src/domain/shared/errors.ts`:

   ```ts
   /** Token captcha kosong, kedaluwarsa, sudah dipakai, atau ditolak. */
   export class CaptchaFailedError extends DomainError {
     readonly code = "CAPTCHA_FAILED";
     constructor(message = "captcha verification failed") {
       super(message);
     }
   }
   /** Layanan captcha tidak bisa dihubungi atau salah konfigurasi. Request tetap ditolak (K64). */
   export class CaptchaUnavailableError extends DomainError {
     readonly code = "CAPTCHA_UNAVAILABLE";
     constructor(message = "captcha verification unavailable") {
       super(message);
     }
   }
   ```

   `presentation/http/error-status.ts`: `CAPTCHA_FAILED: 403`, `CAPTCHA_UNAVAILABLE: 503`.
3. **Port baru** `src/application/ports/captcha-verifier.port.ts`:

   ```ts
   /** Memastikan request form publik berasal dari browser manusia (K62). Token hanya berlaku satu kali. */
   export interface CaptchaVerifier {
     /**
      * Selesai tanpa nilai kalau token sah. Melempar `CaptchaFailedError` (token kosong/ditolak) atau
      * `CaptchaUnavailableError` (layanan verifikasi tidak bisa dipakai; request tetap ditolak, K64).
      */
     verify(token: string | null): Promise<void>;
   }
   ```

4. **Adapter baru** `src/infrastructure/captcha/turnstile-captcha-verifier.ts`:

   ```ts
   import type { CaptchaVerifier } from "../../application/ports/captcha-verifier.port";
   import type { AppLogger } from "../../application/ports/logger.port";
   import { CaptchaFailedError, CaptchaUnavailableError } from "../../domain/shared/errors";

   const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
   /** Batas panjang token menurut dokumentasi Turnstile. */
   const MAX_TOKEN_LENGTH = 2048;
   /** Kode yang berarti konfigurasi atau layanan bermasalah, bukan pengunjung yang ditolak. */
   const SERVICE_ERRORS = new Set(["missing-input-secret", "invalid-input-secret", "internal-error"]);

   export interface TurnstileConfig {
     secretKey: string;
     timeoutMs: number;
   }

   /** Cloudflare Turnstile siteverify. Token dan secret tidak pernah dicatat. `fetchFn` bisa diganti di test. */
   export class TurnstileCaptchaVerifier implements CaptchaVerifier {
     constructor(
       private readonly config: TurnstileConfig,
       private readonly logger: AppLogger,
       private readonly fetchFn: typeof fetch = fetch,
     ) {}

     async verify(token: string | null): Promise<void> {
       if (!token || token.length > MAX_TOKEN_LENGTH) throw new CaptchaFailedError();
       const { status, success, errorCodes } = await this.siteverify(token);
       if (success) return;
       const isServiceError =
         errorCodes.length === 0 || errorCodes.some((code) => SERVICE_ERRORS.has(code));
       if (isServiceError) this.unavailable(status, errorCodes);
       throw new CaptchaFailedError();
     }

     private async siteverify(
       token: string,
     ): Promise<{ status: number; success: boolean; errorCodes: string[] }> {
       try {
         const response = await this.fetchFn(SITEVERIFY_URL, {
           method: "POST",
           headers: { "Content-Type": "application/json" },
           body: JSON.stringify({ secret: this.config.secretKey, response: token }),
           signal: AbortSignal.timeout(this.config.timeoutMs),
         });
         const body: unknown = await response.json();
         return { status: response.status, ...parseResult(body) };
       } catch {
         return this.unavailable(null, []);
       }
     }

     private unavailable(status: number | null, errorCodes: string[]): never {
       this.logger.error(
         { type: "system", event: "captcha.unavailable", status, errorCodes },
         "captcha verification unavailable",
       );
       throw new CaptchaUnavailableError();
     }
   }

   function parseResult(body: unknown): { success: boolean; errorCodes: string[] } {
     if (typeof body !== "object" || body === null) return { success: false, errorCodes: [] };
     const codes =
       "error-codes" in body && Array.isArray(body["error-codes"]) ? body["error-codes"] : [];
     return {
       success: "success" in body && body.success === true,
       errorCodes: codes.filter((code): code is string => typeof code === "string"),
     };
   }
   ```

   Test `turnstile-captcha-verifier.test.ts` di folder yang sama:

   ```ts
   import { describe, expect, it } from "bun:test";
   import { fakeFetch } from "../../../tests/fakes/fake-fetch";
   import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
   import { CaptchaFailedError, CaptchaUnavailableError } from "../../domain/shared/errors";
   import { TurnstileCaptchaVerifier } from "./turnstile-captcha-verifier";

   const SECRET = "secret-uji";
   const TOKEN = "token-uji";

   function setup(response: Response | Error) {
     const { calls, fetchFn } = fakeFetch(response);
     const logger = new InMemoryLogger();
     const config = { secretKey: SECRET, timeoutMs: 1_000 };
     return { calls, logger, verifier: new TurnstileCaptchaVerifier(config, logger, fetchFn) };
   }
   const rejected = (code: string, status = 200) =>
     Response.json({ success: false, "error-codes": [code] }, { status });

   describe("TurnstileCaptchaVerifier", () => {
     it("token sah: satu request ke siteverify, tidak melempar", async () => {
       const { calls, verifier } = setup(Response.json({ success: true, "error-codes": [] }));
       await verifier.verify(TOKEN);
       expect(calls).toHaveLength(1);
     });

     it("token kosong atau lebih dari 2048 karakter ditolak tanpa request", async () => {
       const { calls, verifier } = setup(Response.json({ success: true }));
       for (const token of [null, "", "x".repeat(2049)]) {
         await expect(verifier.verify(token)).rejects.toBeInstanceOf(CaptchaFailedError);
       }
       expect(calls).toHaveLength(0);
     });

     for (const code of ["invalid-input-response", "timeout-or-duplicate"]) {
       it(`${code} → CaptchaFailedError tanpa log error`, async () => {
         const { logger, verifier } = setup(rejected(code));
         await expect(verifier.verify(TOKEN)).rejects.toBeInstanceOf(CaptchaFailedError);
         expect(JSON.stringify(logger)).not.toContain("captcha.unavailable");
       });
     }

     const outages: [string, Response | Error][] = [
       ["secret salah", rejected("invalid-input-secret", 400)],
       ["gangguan Cloudflare", rejected("internal-error")],
       ["respons bukan JSON", new Response("<html>", { status: 502 })],
       ["jaringan putus", new TypeError("fetch failed")],
     ];
     for (const [name, response] of outages) {
       it(`${name} → CaptchaUnavailableError, log tanpa token dan secret`, async () => {
         const { logger, verifier } = setup(response);
         await expect(verifier.verify(TOKEN)).rejects.toBeInstanceOf(CaptchaUnavailableError);
         const logs = JSON.stringify(logger);
         expect(logs).toContain("captcha.unavailable");
         expect(logs).not.toContain(TOKEN);
         expect(logs).not.toContain(SECRET);
       });
     }
   });
   ```

5. **Config**, `src/infrastructure/config/env.ts`. Tambahkan ke `AppConfig`:

   ```ts
   captcha: {
     /** Secret key Cloudflare Turnstile (K62). */
     secretKey: string;
     timeoutMs: number;
   };
   ```

   lalu fungsi ini (dipanggil di `loadConfig` sebagai `captcha: captchaConfig(nodeEnv)`):

   ```ts
   /** Kunci uji resmi Cloudflare: selalu lolos / selalu gagal / token sudah dipakai. */
   const TURNSTILE_TEST_SECRET = /^[123]x0+AA$/;
   const TURNSTILE_ALWAYS_PASS_SECRET = "1x0000000000000000000000000000000AA";

   /** Production wajib memakai secret asli: kunci uji meloloskan token apa pun (K62). */
   function captchaConfig(nodeEnv: AppConfig["nodeEnv"]): AppConfig["captcha"] {
     const timeoutMs = positiveInt("TURNSTILE_TIMEOUT_MS", 5_000);
     if (nodeEnv !== "production") {
       return {
         secretKey: process.env.TURNSTILE_SECRET_KEY || TURNSTILE_ALWAYS_PASS_SECRET,
         timeoutMs,
       };
     }
     const secretKey = required("TURNSTILE_SECRET_KEY", "NODE_ENV=production");
     if (TURNSTILE_TEST_SECRET.test(secretKey)) {
       throw new Error("TURNSTILE_SECRET_KEY must not be a Cloudflare test key in production");
     }
     return { secretKey, timeoutMs };
   }
   ```

   `env.test.ts`: tambahkan `TURNSTILE_SECRET_KEY: "0x4AAAAAAA-dummy-secret"` ke `BASE_ENV` (tanpa ini test production lama
   gagal), lalu:

   ```ts
   describe("loadConfig: captcha", () => {
     function useProduction() {
       Object.assign(process.env, {
         NODE_ENV: "production",
         SHIPPING_PROVIDER: "biteship",
         BITESHIP_API_KEY: "key",
         PAYMENT_PROVIDER: "midtrans",
         MAILER_DRIVER: "resend",
         RESEND_API_KEY: "re_test",
       });
     }

     it("development tanpa env memakai kunci uji Cloudflare yang selalu lolos", () => {
       delete process.env.TURNSTILE_SECRET_KEY;
       expect(loadConfig().captcha).toEqual({
         secretKey: "1x0000000000000000000000000000000AA",
         timeoutMs: 5_000,
       });
     });

     it("production menolak secret kosong dan kunci uji", () => {
       useProduction();
       expect(loadConfig().captcha.secretKey).toBe("0x4AAAAAAA-dummy-secret");
       process.env.TURNSTILE_SECRET_KEY = "";
       expect(() => loadConfig()).toThrow("Missing env: TURNSTILE_SECRET_KEY");
       for (const prefix of ["1", "2", "3"]) {
         process.env.TURNSTILE_SECRET_KEY = `${prefix}x0000000000000000000000000000000AA`;
         expect(() => loadConfig()).toThrow("must not be a Cloudflare test key in production");
       }
     });
   });
   ```

6. **`src/container.ts`**: `captcha: CaptchaVerifier` di tipe `Container`; buat
   `const captcha = new TurnstileCaptchaVerifier(config.captcha, logger);` dan kembalikan di objek container.
7. **CORS**, `src/presentation/http/app.ts`: tambahkan `CAPTCHA_TOKEN_HEADER` ke `allowedHeaders`. Tanpa ini browser
   menolak semua request form.
8. **Test helper**: file baru `tests/fakes/fake-captcha-verifier.ts`:

   ```ts
   import type { CaptchaVerifier } from "../../src/application/ports/captcha-verifier.port";

   /** Meloloskan semua request kecuali `error` diisi. Token yang diterima dicatat untuk pemeriksaan. */
   export class FakeCaptchaVerifier implements CaptchaVerifier {
     readonly tokens: (string | null)[] = [];
     error: Error | null = null;

     async verify(token: string | null): Promise<void> {
       this.tokens.push(token);
       if (this.error) throw this.error;
     }
   }
   ```

   `tests/helpers/test-container.ts`: `captcha: { secretKey: "test-turnstile-secret", timeoutMs: 1_000 }` di `TEST_CONFIG`;
   satu instance `FakeCaptchaVerifier` dipasang di objek container **dan** di `fakes`.
9. **Env**: `.env.example` dan `.env.test` mendapat blok ini; tabel env di `apps/backend/README.md` mendapat dua baris
   dengan isi yang sama.

   ```sh
   # --- Captcha (Cloudflare Turnstile, K62) --------------------------------
   # Secret key widget. Nilai di bawah adalah kunci uji resmi Cloudflare (selalu lolos), DITOLAK di production.
   TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
   # Batas waktu satu verifikasi ke Cloudflare (ms).
   TURNSTILE_TIMEOUT_MS=5000
   ```

**Selesai jika:** `bun run check` lalu `bun run verify` hijau; e2e lama tetap hijau. Commit:
`feat(backend): verifier cloudflare turnstile dan config captcha`.

---

## 2. Tahap 2 — Webclient: token di delapan form

Semua path relatif terhadap `apps/webclient/`.

1. **Port baru** `src/application/ports/captcha.port.ts`:

   ```ts
   /** Nama form; tampil di analitik Turnstile. Hanya huruf, angka, `_`, `-` (maks. 32). */
   export type CaptchaAction =
     | "contact"
     | "career_application"
     | "catalogue_lead"
     | "newsletter"
     | "sign_up"
     | "sign_in"
     | "password_reset"
     | "checkout";

   export interface CaptchaWidget {
     /** Menjalankan satu verifikasi. Token hanya berlaku untuk satu request (K62). */
     getToken(): Promise<string>;
     destroy(): void;
   }

   export interface CaptchaProvider {
     /** Mengunduh script lebih awal supaya pengiriman form tidak menunggu. Tidak pernah melempar. */
     preload(): void;
     /** Memasang widget di `container`. Kosong dan tanpa tinggi sampai pengunjung perlu berinteraksi. */
     mount(container: HTMLElement, action: CaptchaAction): Promise<CaptchaWidget>;
   }
   ```

2. **Adapter baru** `src/infrastructure/captcha/turnstile-captcha.ts`:

   ```ts
   import type { ActionLogger } from "../../application/ports/action-logger.port";
   import type {
     CaptchaAction,
     CaptchaProvider,
     CaptchaWidget,
   } from "../../application/ports/captcha.port";
   import { AppError } from "../../application/shared/app-error";

   const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
   /** Batas tunggu tanpa jawaban, mis. iframe challenge diblokir. Tidak berlaku saat pengunjung mengisi kotak. */
   const SILENT_TIMEOUT_MS = 15_000;

   interface TurnstileOptions {
     sitekey: string;
     action: string;
     appearance: "interaction-only";
     execution: "execute";
     size: "flexible" | "compact";
     theme: "light";
     language: "en";
     retry: "never";
     "refresh-expired": "never";
     "refresh-timeout": "never";
     "response-field": false;
     callback: (token: string) => void;
     /** Mengembalikan true: error sudah ditangani, Turnstile tidak menulisnya ke console. */
     "error-callback": (code: string) => boolean;
     "timeout-callback": () => void;
     "before-interactive-callback": () => void;
   }

   interface TurnstileApi {
     render(container: HTMLElement, options: TurnstileOptions): string | null | undefined;
     execute(widgetId: string): void;
     reset(widgetId: string): void;
     remove(widgetId: string): void;
   }

   declare global {
     interface Window {
       turnstile?: TurnstileApi;
     }
   }

   const failed = () => new AppError(403, "CAPTCHA_FAILED", "captcha verification failed");
   const unavailable = () =>
     new AppError(503, "CAPTCHA_UNAVAILABLE", "captcha verification unavailable");

   let loading: Promise<TurnstileApi> | null = null;

   function loadTurnstile(): Promise<TurnstileApi> {
     loading ??= new Promise<TurnstileApi>((resolve, reject) => {
       const script = document.createElement("script");
       script.src = SCRIPT_URL;
       script.async = true;
       script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(unavailable()));
       script.onerror = () => reject(unavailable());
       document.head.append(script);
     }).catch((error: unknown) => {
       // Pemblokir iklan atau jaringan putus: percobaan berikutnya mengunduh ulang.
       loading = null;
       throw error;
     });
     return loading;
   }

   /** Cloudflare Turnstile, mode Managed, hanya tampil bila perlu (K63). */
   export class TurnstileCaptcha implements CaptchaProvider {
     constructor(
       private readonly siteKey: string,
       private readonly logger: ActionLogger,
     ) {}

     preload(): void {
       loadTurnstile().catch(() => {});
     }

     async mount(container: HTMLElement, action: CaptchaAction): Promise<CaptchaWidget> {
       const api = await loadTurnstile();
       let pending: { resolve: (token: string) => void; reject: (error: AppError) => void } | null =
         null;
       let timer: ReturnType<typeof setTimeout> | undefined;
       const settle = (finish: (current: NonNullable<typeof pending>) => void) => {
         clearTimeout(timer);
         const current = pending;
         pending = null;
         if (current) finish(current);
       };
       const fail = () => settle((current) => current.reject(failed()));
       const widgetId = api.render(container, {
         sitekey: this.siteKey,
         action,
         appearance: "interaction-only",
         execution: "execute",
         // Lebar minimum "flexible" 300px; layar sempit memakai kotak kecil.
         size: container.clientWidth >= 300 ? "flexible" : "compact",
         theme: "light",
         language: "en",
         retry: "never",
         "refresh-expired": "never",
         "refresh-timeout": "never",
         "response-field": false,
         callback: (token) => settle((current) => current.resolve(token)),
         "error-callback": (code) => {
           // 110200 = domain belum didaftarkan di widget, 400020 = site key salah.
           this.logger.log("captcha.error", { code, action }, "warn");
           fail();
           return true;
         },
         "timeout-callback": fail,
         "before-interactive-callback": () => clearTimeout(timer),
       });
       if (!widgetId) throw unavailable();

       let used = false;
       return {
         getToken: () =>
           new Promise<string>((resolve, reject) => {
             fail();
             pending = { resolve, reject };
             timer = setTimeout(() => {
               this.logger.log("captcha.error", { code: "silent-timeout", action }, "warn");
               settle((current) => current.reject(unavailable()));
             }, SILENT_TIMEOUT_MS);
             // Token lama sudah terpakai atau kedaluwarsa: setiap pengiriman memakai token baru.
             if (used) api.reset(widgetId);
             used = true;
             api.execute(widgetId);
           }),
         destroy: () => {
           fail();
           api.remove(widgetId);
         },
       };
     }
   }
   ```

   Jangan mengganti script dengan paket npm, dan jangan menyimpan salinan `api.js` di repo (dilarang Cloudflare).
3. **Hook baru** `src/presentation/hooks/use-captcha.ts`:

   ```ts
   "use client";

   import { type RefCallback, useCallback, useRef } from "react";
   import type { CaptchaAction, CaptchaWidget } from "@/application/ports/captcha.port";
   import { containerClient } from "@/container.client";

   export interface Captcha {
     /** `ref` untuk `<div>` kosong di atas tombol submit. */
     containerRef: RefCallback<HTMLDivElement>;
     /** Untuk `onFocus` form: script baru diunduh saat pengunjung mulai mengisi. */
     preload: () => void;
     /** Panggil sekali per pengiriman, tepat sebelum request. Melempar `AppError`. */
     getToken: () => Promise<string>;
   }

   export function useCaptcha(action: CaptchaAction): Captcha {
     const element = useRef<HTMLDivElement | null>(null);
     const widget = useRef<CaptchaWidget | null>(null);

     // Callback ref, bukan useEffect: widget harus dilepas SEBELUM React membuang elemennya
     // (form di drawer bergantian dipasang), kalau tidak Turnstile kehilangan widgetnya.
     const containerRef = useCallback((node: HTMLDivElement | null) => {
       widget.current?.destroy();
       widget.current = null;
       element.current = node;
     }, []);

     const preload = useCallback(() => containerClient.captcha.preload(), []);

     const getToken = useCallback(async () => {
       const container = element.current;
       if (!container) throw new Error("captcha container is not rendered");
       if (!widget.current) {
         const mounted = await containerClient.captcha.mount(container, action);
         if (element.current !== container) {
           // Form ditutup selagi script diunduh.
           mounted.destroy();
           throw new Error("captcha container was removed");
         }
         widget.current = mounted;
       }
       return widget.current.getToken();
     }, [action]);

     return { containerRef, preload, getToken };
   }
   ```

4. **Env** `src/infrastructure/config/env.ts`; tambahkan juga
   `turnstileSiteKey: turnstileSiteKey(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)` ke objek `env`:

   ```ts
   /** Kunci uji resmi Cloudflare: hasilnya selalu sama, tidak menahan bot. */
   const TURNSTILE_TEST_SITE_KEY = /^[123]x0+(AA|AB|BB|FF)$/;
   const TURNSTILE_ALWAYS_PASS_SITE_KEY = "1x00000000000000000000AA";

   /** Site key Turnstile (K62). Pola K47: build production gagal kalau kosong atau memakai kunci uji. */
   function turnstileSiteKey(value: string | undefined): string {
     if (process.env.NODE_ENV !== "production") return value || TURNSTILE_ALWAYS_PASS_SITE_KEY;
     if (!value || TURNSTILE_TEST_SITE_KEY.test(value)) {
       throw new Error(
         "NEXT_PUBLIC_TURNSTILE_SITE_KEY must be a real Turnstile site key (not a Cloudflare test key) when NODE_ENV=production",
       );
     }
     return value;
   }
   ```

   `.env.example` mendapat `NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA` dengan komentar bahwa nilainya
   kunci uji, di-inline saat build, dan build production **gagal** kalau kosong atau kunci uji. Tabel ENV di
   `README.md` mendapat baris yang sama, plus catatan bahwa e2e kini butuh internet (`challenges.cloudflare.com`).
5. **`src/container.client.ts`**: pindahkan logger ke `const logger = new HttpActionLogger();`, lalu
   `captcha: new TurnstileCaptcha(env.turnstileSiteKey, logger)`.
6. **Kirim token lewat header.** Token adalah parameter **wajib** (`captchaToken: string`) di semua method di bawah, supaya
   form yang lupa mengirimnya gagal typecheck.

   | File | Perubahan |
   |---|---|
   | `infrastructure/http/http-client.ts` | `init` menerima `captchaToken?`; header `CAPTCHA_TOKEN_HEADER` hanya dipasang kalau ada. Argumen keempat `sendData` menjadi `options: { signal?: AbortSignal; captchaToken?: string } = {}`. `sendForm(path, form, captchaToken)` |
   | `infrastructure/repositories/http-order.repository.ts` + port | `checkout(input, captchaToken)`. `quoteShipping` dan `validatePromo` memakai `{ signal }` dan **tanpa** token |
   | `infrastructure/services/http-newsletter.service.ts`, `http-public-forms.service.ts` + port | `subscribe(email, captchaToken)`, `submit(..., captchaToken)` |
   | `application/info/info.use-cases.ts`, `application/order/order.use-cases.ts` | Teruskan sebagai argumen terakhir (`placeOrder(deps, input, now, captchaToken)`) |
   | `infrastructure/auth/better-auth-user-gateway.ts` + port | `signUp`, `signIn`, `requestPasswordReset` menerima token sebagai argumen terakhir |
   | `presentation/hooks/auth.ts`, `presentation/providers/auth-provider.tsx` | Teruskan token. Di `signUp`, pisahkan `captchaToken` dari body: `({ captchaToken, ...input }) => auth.signUp(input, captchaToken)` |

   Header di `http-client.ts`:

   ```ts
   headers: {
     ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
     ...(init.captchaToken ? { [CAPTCHA_TOKEN_HEADER]: init.captchaToken } : {}),
   },
   ```

   Di `better-auth-user-gateway.ts`, header menjadi argumen **kedua** client better-auth, dan `toAppError` mengenali kode
   baru sebelum pemeriksaan lain:

   ```ts
   const withCaptcha = (token: string) => ({ headers: { [CAPTCHA_TOKEN_HEADER]: token } });
   // await authClient.signIn.email({ email, password }, withCaptcha(captchaToken));

   if (error.code === "CAPTCHA_FAILED" || error.code === "CAPTCHA_UNAVAILABLE")
     return new AppError(error.status ?? 403, error.code, message);
   ```

7. **Pesan error.** `presentation/lib/error-message.ts`:

   ```ts
       case "CAPTCHA_FAILED":
         return "We couldn't verify that you're human. Please try again.";
       case "CAPTCHA_UNAVAILABLE":
         return "The security check is unavailable. Turn off any ad blocker, or try again in a moment.";
   ```

   `presentation/lib/checkout-errors.ts`: kedua kode itu mengembalikan `errorMessage(error)`. Tanpa ini checkout menampilkan
   pesan generik.
8. **Pasang di setiap form** pada tabel §0. Polanya selalu sama, contoh `contact-form.tsx`:

   ```tsx
   const captcha = useCaptcha("contact");

   async function onSubmit(values: ContactValues) {
     setSubmitError(null);
     try {
       const captchaToken = await captcha.getToken(); // di dalam try, setelah validasi form lolos
       await sendInquiry(containerClient.inquiries, { /* seperti sebelumnya */ }, captchaToken);
       // …
     } catch (error) {
       setSubmitError(errorMessage(error));
     }
   }

   <form onFocus={captcha.preload} onSubmit={handleSubmit(onSubmit)} noValidate className="…">
     {/* … */}
     <div>
       <div ref={captcha.containerRef} />
       <Button type="submit" /* seperti sebelumnya */ />
     </div>
   </form>
   ```

   - `<div>` pembungkus **wajib**: form memakai `space-y-*`, sehingga container kosong yang berdiri sendiri menambah jarak
     dan mengubah tampilan.
   - `onFocus` membuat script baru diunduh saat form disentuh. Jangan memuat script di `layout.tsx`: newsletter ada di
     footer semua halaman.
   - Yang berbeda dari pola:

     | Form | Perbedaan |
     |---|---|
     | `account-drawer.tsx` | Dua hook (`sign_in`, `sign_up`), satu per form. `signIn`/`signUp` mengembalikan `result` dan tidak melempar, jadi bungkus **hanya** `getToken()` dengan `try/catch` → `setFormError(errorMessage(error)); return;` |
     | `newsletter-form.tsx` | Token diambil di `mutationFn`: `containerClient.newsletter.subscribe(email, await captcha.getToken())`. `onError` menjadi `(error) => toast(errorMessage(error))`. Container diletakkan sebagai anak terakhir `<form>`, tanpa pembungkus |
     | `checkout-flow.tsx` | `onFocus` di `<Container as="form">`. `getToken()` baris pertama di dalam `try` milik `handlePlaceOrder`. Container di atas tombol `Continue to Payment` (step review), **bukan** tombol step details |

9. **Harness parity**, `tools/visual-parity/helpers/stabilize.ts`. Tambahkan fungsi ini, lalu jadikan
   `if (app.target === "new") await stubTurnstile(page);` baris pertama `useClientScenario`:

   ```ts
   /**
    * Pengganti script Turnstile: langsung memberi token uji. Yang asli menolak jam browser yang dibekukan
    * (`setFixedTime`, error 200100) dan butuh internet.
    */
   async function stubTurnstile(page: Page): Promise<void> {
     await page.route("https://challenges.cloudflare.com/turnstile/**", (route) =>
       route.fulfill({
         contentType: "text/javascript",
         body: `(() => {
     const widgets = new Map();
     window.turnstile = {
       render: (_container, options) => {
         const id = String(widgets.size + 1);
         widgets.set(id, options);
         return id;
       },
       execute: (id) => widgets.get(id)?.callback("XXXX.DUMMY.TOKEN.XXXX"),
       reset: () => {},
       remove: () => {},
     };
   })();`,
       }),
     );
   }
   ```

10. **E2e baru** `e2e/captcha.spec.ts`:

    ```ts
    import { expect, test } from "@playwright/test";
    import { uniqueIdentity } from "./helpers/api";

    const TURNSTILE = "https://challenges.cloudflare.com/**";

    test("newsletter: script Turnstile baru dimuat saat form dipakai, dua kiriman memakai dua token", async ({
      page,
    }) => {
      const scripts: string[] = [];
      page.on("request", (r) => {
        if (r.url().includes("/turnstile/v0/api.js")) scripts.push(r.url());
      });
      await page.goto("/about");
      await page.waitForLoadState("networkidle");
      expect(scripts).toHaveLength(0);
      for (let i = 0; i < 2; i++) {
        await page.getByLabel("Email address", { exact: true }).fill(uniqueIdentity("news").email);
        const sent = page.waitForRequest(
          (r) => r.url().endsWith("/newsletter/subscribe") && r.method() === "POST",
        );
        const done = page.waitForResponse(
          (r) => r.url().endsWith("/newsletter/subscribe") && r.request().method() === "POST",
        );
        await page.getByRole("button", { name: "Subscribe" }).click();
        expect((await sent).headers()["x-captcha-response"]).toBeTruthy();
        expect((await done).status()).toBe(200);
        await expect(page.getByLabel("Email address", { exact: true })).toHaveValue("");
      }
      expect(scripts).toHaveLength(1);
    });

    test("script Turnstile diblokir: pesan jelas, request tidak dikirim, bisa dicoba lagi", async ({
      page,
    }) => {
      await page.route(TURNSTILE, (route) => route.abort());
      let sent = 0;
      page.on("request", (r) => {
        if (r.url().includes("/auth/sign-in")) sent++;
      });
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: "Account" }).click();
      await page.getByLabel("Email", { exact: true }).fill("tidak.ada@example.com");
      await page.getByLabel("Password").fill("abcd1234");
      await page.getByRole("button", { name: "Sign In", exact: true }).click();
      await expect(page.getByText(/security check is unavailable/)).toBeVisible();
      expect(sent).toBe(0);
      await page.unroute(TURNSTILE);
      await page.getByRole("button", { name: "Sign In", exact: true }).click();
      await expect(page.getByText(/Invalid login/)).toBeVisible({ timeout: 15_000 });
    });

    test("challenge diblokir setelah script termuat: form tidak menggantung", async ({ page }) => {
      await page.route("https://challenges.cloudflare.com/cdn-cgi/**", (route) => route.abort());
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      await page.getByLabel("Email address", { exact: true }).fill(uniqueIdentity("blok").email);
      await page.getByRole("button", { name: "Subscribe" }).click();
      await expect(page.getByText(/security check is unavailable/)).toBeVisible({ timeout: 20_000 });
    });
    ```

    E2e lain memakai widget asli dengan kunci uji. Kalau ada `toBeVisible` setelah submit yang kini terlalu cepat, longgarkan
    `timeout` pada pemeriksaan itu saja (maksimal 15 detik); jangan menambah `waitForTimeout`.

**Selesai jika:** `bun run check` dan `bun run verify` hijau; e2e webclient hijau, termasuk dua test unggah berkas
(`E2E_OBJECT_STORAGE=1`, butuh MinIO); parity `account`, `info`, dan `checkout` hijau tanpa baseline atau divergensi baru
(`git restore tools/visual-parity/__screenshots__` sesudahnya). Commit: `feat(webclient): token turnstile di form storefront`.

> Dua test parity (`career application sent`, `contact validation errors`) pernah gagal karena screenshot website **lama**
> diambil sebelum halamannya siap. Kalau salah satunya gagal, ulangi test itu untuk project `old` lalu `new`. Kalau tetap
> gagal, itu perbedaan sungguhan.

---

## 3. Tahap 3 — Backend: tolak request tanpa token

1. **`src/presentation/http/public-form.ts`**: `admitPublicForm` menjadi `async … Promise<void>`. Urutannya: rate limit →
   captcha → `setRequestActor`.

   ```ts
   await c.captcha.verify(request.headers.get(CAPTCHA_TOKEN_HEADER));
   ```

   Tambahkan `await` di **keempat** pemanggil: `career.controllers.ts` (1) dan `inquiry.controllers.ts` (3). Tanpa `await`
   request tetap diproses walaupun captcha gagal. Periksa dengan `git grep -n "admitPublicForm(" apps/backend/src`.
2. **`src/presentation/http/modules/order/checkout.controller.ts`**, `POST /`: baris yang sama setelah pemeriksaan limiter
   dan sebelum actor ditetapkan. `/checkout/shipping-cost` dan `/promo/validate` tidak diubah.
3. Skema `response` kelima endpoint itu mendapat `503: errorEnvelope`.
4. **`src/infrastructure/auth/user-auth.ts`**: `createUserAuth` menerima `captcha: CaptchaVerifier` (isi dari
   `container.ts`).

   ```ts
   /** Endpoint yang bisa dipanggil tanpa login dan sering disasar bot (K62). */
   const CAPTCHA_PATHS = new Set(["/sign-up/email", "/sign-in/email", "/request-password-reset"]);

   // toApiError, sebelum pemeriksaan DomainError:
   if (error instanceof CaptchaFailedError)
     throw new APIError("FORBIDDEN", { code: error.code, message: error.message });
   if (error instanceof CaptchaUnavailableError)
     throw new APIError("SERVICE_UNAVAILABLE", { code: error.code, message: error.message });

   // hooks.before, tepat setelah pemeriksaan USER_ALLOWED_PATHS:
   if (CAPTCHA_PATHS.has(ctx.path)) {
     await captcha.verify(ctx.headers?.get(CAPTCHA_TOKEN_HEADER) ?? null).catch(toApiError);
   }
   ```

   Jangan memakai plugin `captcha` bawaan better-auth: error dan log-nya berbeda dari endpoint lain. `admin-auth.ts`
   **tidak** diubah.
5. Pemanggil `createUserAuth` lain: `scripts/auth-cli/user-auth.cli.ts` mendapat `captcha: { verify: async () => {} }`;
   `auth-cookies.test.ts` mendapat `captcha: container.captcha`.
6. **Test baru** `src/presentation/http/app.captcha.test.ts`:

   ```ts
   import { describe, expect, it } from "bun:test";
   import { CAPTCHA_TOKEN_HEADER } from "@khena/shared";
   import { createTestContainer } from "../../../tests/helpers/test-container";
   import { CaptchaFailedError, CaptchaUnavailableError } from "../../domain/shared/errors";
   import { createUserAuth } from "../../infrastructure/auth/user-auth";
   import type { Db } from "../../infrastructure/db/client";
   import { createApp } from "./app";

   const email = "bot@example.com";
   const applicant = { name: "Bot", email, phone: "081234567890" };

   /** Body harus lolos validasi skema: captcha diperiksa sesudahnya. */
   const PUBLIC_ENDPOINTS: { path: string; json?: unknown; form?: Record<string, string> }[] = [
     { path: "/newsletter/subscribe", json: { email } },
     {
       path: "/leads",
       json: {
         firstName: "Bot",
         lastName: "Uji",
         email,
         country: "Indonesia",
         industry: "Interior",
         marketingConsent: false,
         privacyConsent: true,
       },
     },
     { path: "/inquiries", form: { ...applicant, subject: "Halo", message: "Halo" } },
     { path: "/careers/apply", form: applicant },
     {
       path: "/checkout",
       json: {
         ...applicant,
         address: "Jl. Mawar 1",
         city: "Bandung",
         province: "Jawa Barat",
         postalCode: "40115",
         items: [{ sku: "KURSI-001-BLK", quantity: 1 }],
       },
     },
   ];

   function post(endpoint: (typeof PUBLIC_ENDPOINTS)[number], token?: string): Request {
     const headers = new Headers(token ? { [CAPTCHA_TOKEN_HEADER]: token } : {});
     let body: FormData | string;
     if (endpoint.form) {
       const form = new FormData();
       for (const [key, value] of Object.entries(endpoint.form)) form.set(key, value);
       body = form;
     } else {
       headers.set("content-type", "application/json");
       body = JSON.stringify(endpoint.json);
     }
     return new Request(`http://localhost/api${endpoint.path}`, { method: "POST", headers, body });
   }

   describe("captcha di endpoint publik", () => {
     for (const endpoint of PUBLIC_ENDPOINTS) {
       it(`${endpoint.path}: token diteruskan; ditolak → 403; layanan mati → 503`, async () => {
         const container = createTestContainer();
         const app = createApp(container);
         const { captcha } = container.fakes;

         captcha.error = new CaptchaFailedError();
         const failed = await app.handle(post(endpoint, "token-uji"));
         expect(failed.status).toBe(403);
         expect(await failed.json()).toMatchObject({ error: { code: "CAPTCHA_FAILED" } });
         expect(captcha.tokens).toEqual(["token-uji"]);

         captcha.error = new CaptchaUnavailableError();
         const unavailable = await app.handle(post(endpoint));
         expect(unavailable.status).toBe(503);
         expect(await unavailable.json()).toMatchObject({ error: { code: "CAPTCHA_UNAVAILABLE" } });
         expect(captcha.tokens).toEqual(["token-uji", null]);
       });
     }

     it("preflight CORS mengizinkan header token", async () => {
       const container = createTestContainer();
       const res = await createApp(container).handle(
         new Request("http://localhost/api/newsletter/subscribe", {
           method: "OPTIONS",
           headers: {
             origin: container.config.appPublicUrl,
             "access-control-request-method": "POST",
             "access-control-request-headers": CAPTCHA_TOKEN_HEADER,
           },
         }),
       );
       expect(res.headers.get("access-control-allow-headers")).toContain(CAPTCHA_TOKEN_HEADER);
     });
   });

   describe("captcha di auth user", () => {
     function setup() {
       const container = createTestContainer();
       const { captcha } = container.fakes;
       const auth = createUserAuth({
         // Database tidak boleh tersentuh: captcha menolak lebih dulu.
         db: {} as Db,
         config: container.config,
         logger: container.logger,
         captcha,
         policy: {} as Parameters<typeof createUserAuth>[0]["policy"],
         mailer: {} as Parameters<typeof createUserAuth>[0]["mailer"],
       });
       const send = (path: string, body: unknown) =>
         auth.handler(
           new Request(`${container.config.auth.baseUrl}/api/auth${path}`, {
             method: "POST",
             headers: {
               "content-type": "application/json",
               origin: container.config.appPublicUrl,
               [CAPTCHA_TOKEN_HEADER]: "token-uji",
             },
             body: JSON.stringify(body),
           }),
         );
       return { captcha, send };
     }
     const password = "abcd1234";

     for (const [path, body] of [
       ["/sign-in/email", { email, password }],
       ["/sign-up/email", { name: "Bot", email, phone: "081234567890", password }],
       ["/request-password-reset", { email }],
     ] as const) {
       it(`${path}: ditolak → 403, layanan mati → 503, kode ada di body`, async () => {
         const { captcha, send } = setup();
         captcha.error = new CaptchaFailedError();
         const failed = await send(path, body);
         expect(failed.status).toBe(403);
         expect(await failed.json()).toMatchObject({ code: "CAPTCHA_FAILED" });
         captcha.error = new CaptchaUnavailableError();
         const unavailable = await send(path, body);
         expect(unavailable.status).toBe(503);
         expect(await unavailable.json()).toMatchObject({ code: "CAPTCHA_UNAVAILABLE" });
         expect(captcha.tokens).toEqual(["token-uji", "token-uji"]);
       });
     }
   });
   ```

7. **E2e yang memanggil API langsung** harus mengirim header `"X-Captcha-Response": "XXXX.DUMMY.TOKEN.XXXX"`:

   | File | Panggilan |
   |---|---|
   | `apps/webadmin/e2e/helpers/api.ts` | `createOrderViaApi`, `publicPost`, `publicForm` |
   | `apps/webclient/e2e/account-password.spec.ts` | konstanta `headers` |
   | `apps/webclient/e2e/checkout-promo.spec.ts` | `POST /newsletter/subscribe` |
   | `apps/webclient/e2e/orders.spec.ts` | `POST /checkout` |
   | `apps/webclient/e2e/product.spec.ts` | `POST /auth/sign-up/email` |

8. Tambahkan ke `apps/webclient/e2e/captcha.spec.ts`:

   ```ts
   const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;

   test("API menolak newsletter dan auth tanpa token captcha", async ({ request }) => {
     const { email, phone } = uniqueIdentity("bot");
     const attempts: [string, unknown][] = [
       ["/newsletter/subscribe", { email }],
       ["/auth/sign-in/email", { email, password: "abcd1234" }],
       ["/auth/sign-up/email", { name: "Bot", email, phone, password: "abcd1234" }],
       ["/auth/request-password-reset", { email, redirectTo: "http://localhost:3100/reset-password" }],
     ];
     for (const [path, data] of attempts) {
       const response = await request.post(`${API}${path}`, { data });
       expect(response.status(), path).toBe(403);
       expect(JSON.stringify(await response.json()), path).toContain("CAPTCHA_FAILED");
     }
   });
   ```

**Selesai jika:** `bun run check` dan `bun run verify` hijau; seluruh e2e webclient dan webadmin hijau. Commit:
`feat(backend): wajibkan token turnstile di form publik, auth, dan checkout`.

---

## 4. Tahap 4 — Login webadmin

Ditambahkan atas permintaan owner setelah tahap 1–3 (**K66**). Form yang dilindungi hanya login (`/sign-in`): itu satu-satunya
endpoint admin yang bisa dipanggil tanpa sesi.

1. **Backend, satu helper untuk kedua auth.** File baru `apps/backend/src/infrastructure/auth/require-captcha.ts`:

   ```ts
   import { CAPTCHA_TOKEN_HEADER } from "@khena/shared";
   import { APIError } from "better-auth/api";
   import type { CaptchaVerifier } from "../../application/ports/captcha-verifier.port";
   import { CaptchaFailedError, CaptchaUnavailableError } from "../../domain/shared/errors";

   /** Dipakai `hooks.before` auth user dan admin. Error domain diterjemahkan ke APIError di batas library. */
   export async function requireCaptcha(
     captcha: CaptchaVerifier,
     headers: Headers | undefined,
   ): Promise<void> {
     try {
       await captcha.verify(headers?.get(CAPTCHA_TOKEN_HEADER) ?? null);
     } catch (error) {
       if (error instanceof CaptchaFailedError)
         throw new APIError("FORBIDDEN", { code: error.code, message: error.message });
       if (error instanceof CaptchaUnavailableError)
         throw new APIError("SERVICE_UNAVAILABLE", { code: error.code, message: error.message });
       throw error;
     }
   }
   ```

   - `user-auth.ts`: hapus dua pemeriksaan `Captcha…Error` di `toApiError`; hook menjadi
     `if (CAPTCHA_PATHS.has(ctx.path)) await requireCaptcha(captcha, ctx.headers);`.
   - `admin-auth.ts`: `createAdminAuth` menerima `captcha: CaptchaVerifier`. Di `hooks.before`, setelah whitelist:
     `if (ctx.path === "/sign-in/email") await requireCaptcha(captcha, ctx.headers);`.
   - Pemanggil `createAdminAuth`: `container.ts`, `auth-cookies.test.ts`, dan `scripts/auth-cli/admin-auth.cli.ts`
     (`captcha: { verify: async () => {} }`).
   - `app.captcha.test.ts`: ganti blok `describe("captcha di auth user", …)` dari tahap 3 dengan ini (impor
     `createAdminAuth`):

   ```ts
   describe("captcha di auth user dan admin", () => {
     // Database tidak boleh tersentuh: captcha menolak lebih dulu.
     const db = {} as Db;
     const password = "abcd1234";

     function setup(scope: "user" | "admin") {
       const container = createTestContainer();
       const { captcha } = container.fakes;
       const { config, logger } = container;
       const auth =
         scope === "admin"
           ? createAdminAuth({
               db,
               config,
               captcha,
               hasher: {} as Parameters<typeof createAdminAuth>[0]["hasher"],
             })
           : createUserAuth({
               db,
               config,
               logger,
               captcha,
               policy: {} as Parameters<typeof createUserAuth>[0]["policy"],
               mailer: {} as Parameters<typeof createUserAuth>[0]["mailer"],
             });
       const send = (path: string, body: unknown) =>
         auth.handler(
           new Request(`${config.auth.baseUrl}/api${path}`, {
             method: "POST",
             headers: {
               "content-type": "application/json",
               origin: scope === "admin" ? config.adminAppUrl : config.appPublicUrl,
               [CAPTCHA_TOKEN_HEADER]: "token-uji",
             },
             body: JSON.stringify(body),
           }),
         );
       return { captcha, send };
     }

     for (const [scope, path, body] of [
       ["user", "/auth/sign-in/email", { email, password }],
       ["user", "/auth/sign-up/email", { name: "Bot", email, phone: "081234567890", password }],
       ["user", "/auth/request-password-reset", { email }],
       ["admin", "/admin/auth/sign-in/email", { email, password }],
     ] as const) {
       it(`${path}: ditolak → 403, layanan mati → 503, kode ada di body`, async () => {
         const { captcha, send } = setup(scope);
         captcha.error = new CaptchaFailedError();
         const failed = await send(path, body);
         expect(failed.status).toBe(403);
         expect(await failed.json()).toMatchObject({ code: "CAPTCHA_FAILED" });
         captcha.error = new CaptchaUnavailableError();
         const unavailable = await send(path, body);
         expect(unavailable.status).toBe(503);
         expect(await unavailable.json()).toMatchObject({ code: "CAPTCHA_UNAVAILABLE" });
         expect(captcha.tokens).toEqual(["token-uji", "token-uji"]);
       });
     }
   });
   ```

2. **Webadmin** (`apps/webadmin/src/`). Pola setiap app punya adapter sendiri tetap dipakai: salin dari webclient, jangan
   memindahkannya ke `packages/shared` (paket itu dipakai backend dan tidak boleh bergantung pada DOM).

   | File | Isi |
   |---|---|
   | `application/ports/captcha.port.ts` | Sama dengan webclient, tetapi `CaptchaAction = "admin_sign_in"` |
   | `infrastructure/captcha/turnstile-captcha.ts` | Sama dengan webclient, tetapi `siteKey` dan `logger` ditulis sebagai field biasa yang diisi di constructor (`erasableSyntaxOnly` melarang parameter property) |
   | `presentation/hooks/use-captcha.ts` | Sama dengan webclient, tanpa `"use client"`, impor relatif, memakai `container` |
   | `infrastructure/config/env.ts` | `turnstileSiteKey: import.meta.env.VITE_TURNSTILE_SITE_KEY \|\| "1x00000000000000000000AA"` |
   | `container.ts` | `const logger = new HttpActionLogger();` lalu `captcha: new TurnstileCaptcha(env.turnstileSiteKey, logger)` |
   | `application/ports/auth-gateway.port.ts`, `infrastructure/auth/better-auth-admin-gateway.ts` | `signIn(email, password, captchaToken)`; header di argumen kedua `signIn.email`; kode `CAPTCHA_*` dilempar sebagai `AppError` dengan kode yang sama, sebelum error umum "sign in failed" |
   | `presentation/lib/error-message.ts` | Dua pesan yang sama dengan webclient |
   | `presentation/pages/login/SignInPage.tsx` | `useCaptcha("admin_sign_in")`; `onFocus={captcha.preload}` di `<form>`; `await captcha.getToken()` di `mutationFn`; container dan tombol dibungkus satu `<Box>` karena `Stack` memberi jarak ke setiap anak |

3. **Build gagal tanpa kunci asli.** Env Vite yang salah baru terlihat saat halaman dibuka, jadi periksa di
   `apps/webadmin/vite.config.ts`:

   ```ts
   import path from "node:path";
   import react from "@vitejs/plugin-react";
   import { defineConfig, loadEnv } from "vite";

   /** Kunci uji resmi Cloudflare: hasilnya selalu sama, tidak menahan bot. */
   const TURNSTILE_TEST_SITE_KEY = /^[123]x0+(AA|AB|BB|FF)$/;

   export default defineConfig(({ command, mode }) => {
     // Env Vite tidak diperiksa saat build, jadi diperiksa di sini: build gagal, bukan halaman login (K66).
     const siteKey = loadEnv(mode, import.meta.dirname, "VITE_").VITE_TURNSTILE_SITE_KEY;
     if (command === "build" && (!siteKey || TURNSTILE_TEST_SITE_KEY.test(siteKey))) {
       throw new Error(
         "VITE_TURNSTILE_SITE_KEY must be a real Turnstile site key (not a Cloudflare test key) for vite build",
       );
     }
     return {
       plugins: [react()],
       resolve: {
         alias: { "@": path.resolve(import.meta.dirname, "src") },
       },
     };
   });
   ```

   `.env.example` dan tabel ENV di `README.md` mendapat `VITE_TURNSTILE_SITE_KEY` (kunci uji), dan README menyebut e2e butuh
   internet.
4. **Harness parity:** `useScenario` di `stabilize.ts` juga memanggil `stubTurnstile` untuk target `new` (halaman sign in admin
   memakai jam beku).
5. **E2e:**
   - `apps/webadmin/e2e/helpers/auth.ts`: `login()` menunggu respons `/admin/auth/sign-in/email` (batas 15 detik) setelah
     menekan tombol, supaya semua pemanggil tidak berlomba dengan verifikasi.
   - `apps/webadmin/e2e/auth.spec.ts`: `toHaveURL(/\/products$/)` memakai `timeout: 15_000`.
   - `apps/webclient/e2e/helpers/admin.ts`: `loginAdmin` mengirim header `X-Captcha-Response`.
   - File baru `apps/webadmin/e2e/captcha.spec.ts`:

   ```ts
   import { expect, test } from "@playwright/test";
   import { OWNER } from "./helpers/auth";

   const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;
   const TURNSTILE = "https://challenges.cloudflare.com/**";

   test("API menolak login admin tanpa token captcha walaupun password benar", async ({ request }) => {
     const response = await request.post(`${API}/admin/auth/sign-in/email`, { data: OWNER });
     expect(response.status()).toBe(403);
     expect(await response.json()).toMatchObject({ code: "CAPTCHA_FAILED" });
   });

   test("script Turnstile diblokir: login tidak dikirim, pesan jelas, bisa dicoba lagi", async ({
     page,
   }) => {
     await page.route(TURNSTILE, (route) => route.abort());
     let sent = 0;
     page.on("request", (r) => {
       if (r.url().endsWith("/admin/auth/sign-in/email")) sent++;
     });
     await page.goto("/sign-in");
     await page.getByLabel("Email Address").fill(OWNER.email);
     await page.getByLabel("Password", { exact: true }).fill(OWNER.password);
     await page.getByRole("button", { name: "Sign in" }).click();
     await expect(page.getByText(/security check is unavailable/)).toBeVisible();
     expect(sent).toBe(0);

     await page.unroute(TURNSTILE);
     await page.getByRole("button", { name: "Sign in" }).click();
     await expect(page.getByTestId("admin-name")).toHaveText("Super Admin", { timeout: 15_000 });
   });
   ```

**Selesai jika:** `bun run check` dan `bun run verify` hijau; e2e webclient dan webadmin hijau; parity
`specs/webadmin/sign-in` hijau tanpa baseline baru; `vite build` gagal untuk kunci kosong dan kunci uji. Commit:
`feat(webadmin): turnstile di login admin`.

---

## 5. Tahap 5 — Deploy dan dokumentasi

1. `render.yaml`:
   - `khena-backend`: `TURNSTILE_SECRET_KEY` (`sync: false`, komentar: server GAGAL start kalau kosong atau kunci uji) dan
     `TURNSTILE_TIMEOUT_MS` = `"5000"`.
   - `khena-webclient`: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (`sync: false`, komentar: build GAGAL kalau kosong atau kunci uji).
   - `khena-webadmin`: `VITE_TURNSTILE_SITE_KEY` (`sync: false`), nilainya sama dengan webclient.
2. [`docs/deploy-render.md`](../deploy-render.md):
   - Tahap 2, baris tabel baru **Captcha**: Cloudflare Turnstile → `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`,
     `VITE_TURNSTILE_SITE_KEY`, dengan langkah **[OWNER]** di bawah.
   - Tahap 4: key di tabel env masing-masing layanan.
   - Tahap 6: tambahkan domain production ke hostname widget sebelum pindah domain.
   - Smoke test 5.2, baris baru: kirim form kontak dan newsletter dari `https://<webclient>` → berhasil;
     `curl -X POST https://<backend>/api/newsletter/subscribe -H "content-type: application/json" -d '{"email":"uji@example.com"}'`
     → HTTP 403 `CAPTCHA_FAILED`.

   Langkah **[OWNER]** membuat kunci:

   1. Cloudflare Dashboard → **Turnstile** → **Add widget**. Domain tidak perlu memakai DNS Cloudflare.
   2. Hostname: `<webclient>.onrender.com`, `<webadmin>.onrender.com`, dan domain production (mis. `khena.co.id`; subdomain ikut tercakup). Tanpa
      `https://`, port, atau path. Jangan menambahkan `localhost`.
   3. Widget mode: **Managed**.
   4. **Site Key** → `NEXT_PUBLIC_TURNSTILE_SITE_KEY` di `khena-webclient` dan
      `VITE_TURNSTILE_SITE_KEY` di `khena-webadmin`. **Secret Key** → `TURNSTILE_SECRET_KEY` di
      `khena-backend`. Isi langsung di Render, jangan kirim lewat chat.

3. Dokumentasi lain:
   - `apps/backend/README.md`: bagian **Captcha** (endpoint, tempat pemeriksaan, kode error, header untuk `curl` lokal), diagram
     alur admin, dan daftar kode error.
   - `docs/handoff-backend.md`: bagian baru di akhir berisi endpoint dan header.
   - `apps/webclient/README.md`: alur data dan catatan parity. `README.md` root: `bun run build` butuh site key asli.
4. Tulis di laporan akhir, **sebelum** owner menyuruh merge ke `main`:
   - Ketiga env harus sudah diisi di Render. Kalau belum, start backend serta build webclient dan webadmin gagal.
   - Render men-deploy setiap layanan terpisah. Selama jeda itu, dan di tab browser yang belum di-refresh, pengiriman form
     bisa gagal.
5. Kerjakan checklist §6, lalu ubah status 29 di [README](README.md).

**Selesai jika:** `bun run verify` hijau; `bun run parity` penuh hijau (screenshot dikembalikan);
`git grep -nE "0x4[A-Za-z0-9_-]{15,}"` hanya menampilkan `0x4AAAAAAA-dummy-secret` (bukan kunci asli). Commit:
`chore(root): env turnstile di blueprint dan docs deploy`.

## 6. Checklist pengujian manual

Di lokal (kunci uji):

- [x] Kedelapan form terkirim, dan tampilannya tidak berubah.
- [x] `NEXT_PUBLIC_TURNSTILE_SITE_KEY=3x00000000000000000000FF` → kotak centang muncul di atas tombol, tidak terpotong di lebar
      1280, 390, dan 320 px, dan tidak hilang walaupun didiamkan lebih dari 15 detik.
- [x] `TURNSTILE_SECRET_KEY=2x0000000000000000000000000000000AA` di backend → form menampilkan "We couldn't verify…".
- [x] `TURNSTILE_SECRET_KEY=salah` di backend → form menampilkan "The security check is unavailable…", dan log backend memuat
      `captcha.unavailable` tanpa token maupun secret (isi log diperiksa lewat unit test, karena log e2e dimatikan).
- [x] Sign in dengan password salah lalu benar → percobaan kedua berhasil tanpa refresh.
- [x] `next build` dengan site key kosong atau kunci uji → gagal dengan pesan yang menyebut nama env.
- [x] Login webadmin berhasil; dengan password salah muncul "invalid credentials", lalu percobaan kedua berhasil.
- [x] POS, ongkir, dan validasi promo tidak terpengaruh.

Setelah deploy, dengan kunci asli **[OWNER]**:

- [ ] Smoke test 5.2 di `docs/deploy-render.md`.
- [ ] Analitik widget di Cloudflare menampilkan action `contact` dan `newsletter`.

Kalau semua form gagal dan log aksi memuat `captcha.error`: kode `110200` berarti domain belum terdaftar di widget,
`400020` berarti site key salah.

## 7. Di Luar Scope (JANGAN dikerjakan)

- Turnstile di form webadmin selain login, ubah profil, ganti password, reset password (sudah memakai token email), ongkir, validasi promo,
  wishlist, dan webhook Midtrans.
- Meloloskan request saat Cloudflare mati, dalam bentuk apa pun (K64), termasuk env untuk mematikan captcha.
- Mengubah batas rate limiter atau menambah aturan WAF Cloudflare.
- Memeriksa `hostname`/`action` di backend atau mengirim `remoteip`.
- Mengubah teks halaman Privacy tanpa teks dari owner.
