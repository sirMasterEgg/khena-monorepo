# 23 — Pengiriman Email: Resend, Mailtrap, dan Console Development

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **22**.
- Pola yang dipakai ulang: port `Mailer` + adapter `OutboxFileMailer` dan email reset password
  [17 §4.1](17-webclient-identik.md#41-backend-lupa-password--mailer-k26), config env
  `apps/backend/src/infrastructure/config/env.ts` [03](03-backend-fondasi.md), larangan data sensitif di log
  [00 §7.3](00-aturan-global.md#73-data-yang-dilarang-masuk-log), adapter layanan luar dengan `fetch`
  (pola Biteship/Midtrans di `infrastructure/shipping`, `infrastructure/payment`).
- Keputusan owner: K26 (direvisi), **K44, K45** ([00 §13.3](00-aturan-global.md#133-keputusan-tambahan-2026-12-11-berlaku-untuk-instruksi-1823)).

## 0. Ringkasan

| `MAILER_DRIVER` | Adapter | Boleh di `NODE_ENV` | Default untuk |
|---|---|---|---|
| `console` | `ConsoleMailer` — cetak email ke stdout | `development` saja | `development` |
| `outbox` | `OutboxFileMailer` (sudah ada) — file JSON, dibaca e2e lupa password | `development`, `test` | `test` |
| `resend` | `ResendMailer` — Resend HTTP API (**primary**) | semua | - (production **wajib** diisi eksplisit) |
| `mailtrap` | `MailtrapMailer` — Mailtrap API, mode `sending` (kirim sungguhan) atau `sandbox` (Email Testing inbox) | semua | - |

Hanya **satu** driver aktif dalam satu proses. Tidak ada failover otomatis: berpindah dari Resend ke Mailtrap
cukup dengan mengganti env lalu restart.

Pemakai port tidak berubah (`user-auth.ts` → `mailer.send(...)`).

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K44:** Resend adalah layanan email **utama** (driver production default yang disarankan). Mailtrap
  **disiapkan** sebagai alternatif yang bisa dipilih lewat env, mendukung mode `sending` dan `sandbox`. Satu
  driver aktif, tanpa failover otomatis.
- **K45:** di development email dicetak ke **console** (stdout), termasuk tautan reset password, supaya bisa
  dipakai langsung saat mencoba. Ini pengecualian 00 §7.3 yang **hanya** berlaku untuk `ConsoleMailer` saat
  `NODE_ENV=development`: tidak lewat pino, tidak masuk file log. Config menolak `console` di `test`/`production`.
- Adapter memakai `fetch` (bawaan Bun), **tanpa** SDK `resend`/`mailtrap` (tidak ada dependency baru).

### Asumsi (konfirmasi ke owner kalau ragu)

- Domain pengirim (`MAIL_FROM`) sudah diverifikasi di Resend/Mailtrap oleh owner. Model **tidak** mengirim email
  sungguhan; semua test memakai `fetch` palsu.

---

## 1. Tahap 1 — Config dan adapter

### 1.1 Env (`infrastructure/config/env.ts`)

```ts
mail: {
  driver: "console" | "outbox" | "resend" | "mailtrap";
  /** Header From, mis. "Khena <no-reply@khena.co.id>". */
  from: string;
  outboxDir: string;
  resend?: { apiKey: string };
  mailtrap?: { apiToken: string; mode: "sending" | "sandbox"; inboxId?: string };
  /** Batas waktu satu request ke penyedia email. */
  timeoutMs: number;
};
```

| Env | Aturan |
|---|---|
| `MAILER_DRIVER` | `oneOf([...4 nilai])`; default `console` kalau `development`, `outbox` kalau `test`; di `production` **wajib** diisi dan hanya `resend`/`mailtrap` |
| `console` di luar `development`, `outbox` di `production` | `throw new Error("MAILER_DRIVER=<x> is not allowed when NODE_ENV=<y>")` |
| `RESEND_API_KEY` | Wajib kalau driver `resend` (`Missing env: RESEND_API_KEY (required when MAILER_DRIVER=resend)`) |
| `MAILTRAP_API_TOKEN` | Wajib kalau driver `mailtrap` |
| `MAILTRAP_MODE` | `sending` (default) / `sandbox` |
| `MAILTRAP_INBOX_ID` | Wajib kalau `MAILTRAP_MODE=sandbox` |
| `MAIL_TIMEOUT_MS` | Default `10000` |

Perbarui `apps/backend/.env.example` (bagian Email: jelaskan keempat driver, contoh nilai kosong untuk kunci)
dan `.env.test` (tetap `outbox`, tanpa kunci). Test config: setiap baris tabel di atas.

### 1.2 Helper bersama `infrastructure/mail/`

- `mailbox.ts`: `parseMailbox("Khena <no-reply@khena.co.id>") → { name: "Khena", email: "no-reply@khena.co.id" }`;
  tanpa nama → `{ email }`. Dipakai saat config dibaca (format salah → error start-up). Test.
- `mail-delivery-error.ts`: `class MailDeliveryError extends Error { provider; status?: number }`. Pesan
  **tidak** boleh memuat isi email.
- Semua adapter menerima `fetch` lewat constructor (`fetchFn: typeof fetch = fetch`) supaya bisa dites, dan
  memakai `AbortSignal.timeout(timeoutMs)`.

### 1.3 Adapter

| Kelas | Request | Sukses | Gagal |
|---|---|---|---|
| `ConsoleMailer` | - | `console.info` blok teks: garis pemisah, `From`, `To`, `Subject`, isi `text` (bukan `html`) | - |
| `ResendMailer` | `POST https://api.resend.com/emails`, header `Authorization: Bearer <key>`, JSON `{ from, to: [to], subject, text, html? }` | 2xx berisi `id` | Non-2xx / timeout / jaringan → `MailDeliveryError("resend", status)` |
| `MailtrapMailer` mode `sending` | `POST https://send.api.mailtrap.io/api/send`, header `Authorization: Bearer <token>`, JSON `{ from: { email, name }, to: [{ email: to }], subject, text, html? }` | 2xx `success: true` | sama, provider `mailtrap` |
| `MailtrapMailer` mode `sandbox` | `POST https://sandbox.api.mailtrap.io/api/send/<inboxId>`, header dan body sama | sama | sama |

- `ConsoleMailer` adalah satu-satunya kode backend yang boleh memakai `console` (beri komentar yang merujuk K45).
- Jangan mencatat API key, body request, atau isi email ke logger.
- Kalau dokumentasi resmi Resend/Mailtrap yang kamu baca menyebut URL/header/body berbeda dari tabel ini,
  **berhenti dan tanya** (00 §12 butir 6).

### 1.4 Wiring (`container.ts`)

Fungsi `createMailer(config, deps)` di `infrastructure/mail/create-mailer.ts` memilih adapter dari
`config.mail.driver`; `container.ts` memanggilnya menggantikan `new OutboxFileMailer(...)` langsung. Saat start,
logger mencatat `{ type: "system", mailer: <driver> }` (tanpa kunci).

### 1.5 Test

Untuk tiap adapter dengan `fetch` palsu: URL, method, header `Authorization`, dan body persis tabel 1.3; respons
2xx → selesai; 401/422/500 → `MailDeliveryError` dengan `status`; timeout → `MailDeliveryError` tanpa status;
pesan error tidak memuat subjek/isi/tautan. `ConsoleMailer`: spy `console.info` menerima `To` dan `Subject`.
`createMailer`: driver → kelas yang benar.

**Selesai jika:** `bun run verify` hijau. Commit: `feat(backend): adapter email resend, mailtrap, dan console`.

---

## 2. Tahap 2 — Pemakaian di reset password dan dokumentasi

1. `infrastructure/auth/user-auth.ts` `sendResetPassword`:
   - **Jangan** `await` pengiriman di jalur respons (mencegah perbedaan waktu respons yang membocorkan email
     terdaftar). Jalankan `void sendResetEmail(...)` dengan `.catch` yang mencatat
     `logger.error({ type: "system", event: "mail.send_failed", provider, status }, "reset password email failed")`.
     **Jangan** catat alamat email, subjek, atau tautan. Periksa rekomendasi `sendResetPassword` di dokumentasi
     better-auth di `node_modules/better-auth`; kalau bertentangan, berhenti dan tanya.
   - Tambah `html` sederhana (paragraf + tautan) selain `text`; teks bahasa Inggris tetap sama.
2. E2E `apps/webclient/e2e/password-reset.spec.ts` tetap memakai outbox. Karena pengiriman tidak lagi di-`await`,
   helper `latestMailTo` harus **menunggu** file muncul (poll sampai 5 detik) bila belum menunggu.
3. Dokumentasi:
   - `apps/backend/README.md` (atau README root yang menjelaskan env backend): cara memilih driver, kunci
     yang dibutuhkan, dan cara pindah ke Mailtrap (ganti `MAILER_DRIVER` + token, restart).
   - Komentar di `mailer.port.ts` diperbarui (tidak lagi "adapter saat ini hanya outbox").
4. Uji manual oleh owner (bukan model): `MAILER_DRIVER=resend` dengan kunci asli → minta reset password →
   email sampai; ulangi dengan `mailtrap` mode `sandbox` → email muncul di inbox Mailtrap.

**Selesai jika:** `bun run verify` hijau; `bun run --cwd apps/webclient test:e2e -- password-reset` hijau;
`bun run dev` backend dengan `.env` development tanpa `MAILER_DRIVER` → reset password mencetak email ke
terminal. Perbarui status 23 di README. Commit: `feat(backend): reset password memakai layanan email terpilih`.

## 3. Checklist pengujian manual

- [ ] Development: email reset tampil di terminal backend, tidak ada di `logs/`.
- [ ] `NODE_ENV=production` dengan `MAILER_DRIVER=console` → backend menolak start dengan pesan jelas.
- [ ] Resend dimatikan (kunci salah) → permintaan reset tetap menjawab sukses ke pengguna, log berisi
      `mail.send_failed` tanpa alamat email.

## 4. Di Luar Scope (JANGAN dikerjakan)

- Failover otomatis Resend → Mailtrap, antrean/retry email.
- Template email bermerek, email verifikasi pendaftaran, email notifikasi admin, email waitlist (09).
- SDK resmi Resend/Mailtrap.
