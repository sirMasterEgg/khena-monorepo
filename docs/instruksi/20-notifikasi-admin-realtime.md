# 20 — Notifikasi Admin Realtime (Backend + Webadmin)

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **19**.
- Pola yang dipakai ulang: use case + UoW [03](03-backend-fondasi.md), RBAC [04](04-backend-auth-rbac.md),
  webhook Midtrans [06](06-backend-checkout-order.md), stok ledger + `min_stock_alert` [05](05-backend-katalog-media.md)/[13](13-stok-supplier-purchase-order.md),
  pesan kontak/lamaran/lead/newsletter [16 §2](16-cms-karier-pesan-dashboard.md#2-tahap-2--backend-karier-pesan-lead-newsletter),
  divergensi + regresi parity [18 §1](18-storefront-jujur-katalog-data-situs.md#1-tahap-1--harness-parity-divergensi-dan-baseline-regresi).
- Referensi lama: **tidak ada** (backpanel lama hanya punya ikon lonceng tanpa fungsi). Fitur ini baru.
- Keputusan owner: K19, K31, **K38** (+ pengecualian envelope SSE di [00 §4.3](00-aturan-global.md#43-pengecualian-envelope-hanya-ini-tidak-boleh-ditambah-tanpa-izin-owner)).

## 0. Ringkasan

```mermaid
sequenceDiagram
  participant UC as Use case (dalam uow.run)
  participant DB as Postgres
  participant UOW as DrizzleUnitOfWork
  participant HUB as InMemoryNotificationHub
  participant SSE as GET /api/admin/notifications/stream
  participant WA as Webadmin (EventSource)
  UC->>DB: insert notifications (transaksi yang sama dengan event)
  UOW->>HUB: publish() SETELAH commit
  HUB->>SSE: listener tiap koneksi (disaring permission)
  SSE->>WA: event "notification"
  WA->>WA: invalidate query summary/list + toast
```

| Kejadian | `type` | Permission penerima | Judul (UI, Inggris) | Isi | Tautan |
|---|---|---|---|---|---|
| Webhook Midtrans mengubah order **menjadi** paid | `order_paid` | `order.read` | `New paid order` | `<invoice> from <buyerName>` | `/orders/<orderId>` |
| Pesan kontak baru | `inquiry_received` | `inquiry.read` | `New contact message` | `<name>: <subject>` | `/messages/<inquiryId>` |
| Lamaran kerja baru | `application_received` | `applicant.read` | `New job application` | `<name> applied for <jobTitle>` atau `<name> sent a general application` | `/applications` |
| Stok varian turun ke batas menipis | `stock_low` | `stock.read` | `Stock running low` | `<productName> (<sku>): <qty> left` | `/stocks` |
| Stok varian menjadi habis | `stock_out` | `stock.read` | `Out of stock` | `<productName> (<sku>) is out of stock` | `/stocks` |
| Permintaan katalog baru | `lead_received` | `lead.read` | `New catalogue request` | `<firstName> <lastName> (<industry>)` | `/newsletter` |
| Subscriber newsletter **baru** | `newsletter_subscribed` | `newsletter.read` | `New newsletter subscriber` | `<email>` | `/newsletter` |

Isi dipotong maks 500 karakter, judul maks 255.

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K38:** notifikasi disimpan di database, status dibaca **per admin**, dikirim realtime lewat
  **Server-Sent Events**. Backend diasumsikan **satu instance**: penyiar di memori proses lewat port
  (`NotificationPublisher`/`NotificationSubscriber`) supaya bisa diganti Postgres `LISTEN/NOTIFY` nanti (09).
- Endpoint stream adalah **pengecualian envelope** (00 §4.3). Error **sebelum** stream dimulai (401/403) tetap envelope.
- Admin hanya melihat notifikasi yang (a) permission-nya ia miliki, (b) dibuat **setelah** akun
  administratornya dibuat, (c) berumur ≤ 30 hari (`NOTIFICATION_WINDOW_DAYS = 30`).
- Notifikasi dibuat di **transaksi yang sama** dengan kejadiannya dan disiarkan **setelah commit** (rollback =
  tidak ada notifikasi).
- Stok: `stock_out` kalau `sebelum > 0 && sesudah <= 0`; `stock_low` kalau `min_stock_alert > 0 &&
  sesudah > 0 && sesudah <= min_stock_alert && sebelum > min_stock_alert` (sama dengan definisi
  `RUNNING_LOW`/`OUT_OF_STOCK` di `drizzle-stock.query.ts`). Hanya saat **melewati** batas, bukan setiap mutasi.

---

## 1. Tahap 1 — Backend: tabel, domain, repository, penyiar

### 1.1 Shared

- `packages/shared/src/enums.ts`: `NOTIFICATION_TYPES = ["order_paid","inquiry_received","application_received","stock_low","stock_out","lead_received","newsletter_subscribed"] as const` + tipe.
- `packages/shared/src/dto/notification.ts` (ekspor dari index):
  ```ts
  export interface AdminNotificationDto {
    id: string;
    type: NotificationType;
    title: string;
    body: string;
    link: string;
    createdAt: string;
    readAt: string | null;
  }
  export interface NotificationSummaryDto { unread: number }
  ```
- **Tidak** ada modul permission baru (setiap admin boleh membaca notifikasinya sendiri).

### 1.2 Tabel (satu migrasi `notifications`)

| Tabel | Kolom |
|---|---|
| `notifications` | `id`, `type` varchar(30), `required_permission` varchar(100), `title` varchar(255), `body` varchar(500), `link` varchar(500), audit. Index `(created_at)`, `(required_permission, created_at)`, `(deleted_at)` |
| `notification_reads` | `id`, `notification_id` FK `notifications`, `administrator_id` FK `administrators`, `read_at` timestamptz, audit. Partial unique `(notification_id, administrator_id)`, index `administrator_id` |

### 1.3 Domain `apps/backend/src/domain/notification/`

- `notification.ts`: tipe `NewNotification { id; type; requiredPermission: PermissionCode; title; body; link }`,
  peta `NOTIFICATION_PERMISSION: Record<NotificationType, PermissionCode>` (tabel §0), konstanta
  `NOTIFICATION_WINDOW_DAYS`, dan builder murni per tipe (`orderPaidNotification(order)`, …) yang menghasilkan
  judul/isi/tautan persis tabel §0 (termasuk pemotongan).
- `stock-alert.ts`: `detectStockAlerts(variantIds, before: Map, after: Map, info: Map<variantId, { sku; productName; minStockAlert }>)`
  → daftar `{ kind: "low" | "out"; sku; productName; qty }`. Saldo yang tidak ada di map = 0.
- `notification.repository.ts` (interface):
  ```ts
  export interface NotificationRepository {
    create(n: NewNotification, actor: Actor): Promise<void>;
    listForAdmin(q: AdminNotificationQuery): Promise<{ items: AdminNotificationRow[]; total: number }>;
    countUnread(q: AdminNotificationScope): Promise<number>;
    /** null kalau tidak terlihat oleh admin ini (scope). */
    markRead(id: string, scope: AdminNotificationScope, now: Date, actor: Actor): Promise<{ readAt: Date } | null>;
    markAllRead(scope: AdminNotificationScope, now: Date, actor: Actor): Promise<number>;
  }
  // scope = { administratorId, permissions, adminCreatedAt, since }
  ```
- Test domain: setiap builder; `detectStockAlerts` untuk semua cabang (turun dari 10 ke 5 dengan min 5 → low;
  5 → 4 → tidak ada; 1 → 0 → out; 0 → 0 → tidak ada; naik → tidak ada; min 0 → tidak pernah low).

### 1.4 Penyiar dan UoW

1. Port `application/ports/notification-hub.port.ts`:
   ```ts
   export interface PublishedNotification extends NewNotification { createdAt: Date }
   export interface NotificationPublisher { publish(n: PublishedNotification): void }
   export interface NotificationSubscriber {
     /** Mengembalikan fungsi berhenti berlangganan. */
     subscribe(listener: (n: PublishedNotification) => void): () => void;
   }
   ```
2. `infrastructure/notification/in-memory-notification-hub.ts` mengimplementasikan keduanya (`Set` listener;
   error satu listener dicatat logger dan tidak menghentikan listener lain; method `listenerCount()` untuk test).
3. `DrizzleNotificationRepository` menerima callback opsional `onCreated(n: PublishedNotification)` dan
   memanggilnya setelah insert berhasil.
4. `createRepositories(executor, hooks?)` meneruskan `hooks.onNotificationCreated` ke repository itu.
5. `DrizzleUnitOfWork`:
   ```ts
   async run<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
     const created: PublishedNotification[] = [];
     const result = await this.db.transaction((tx) =>
       work(createRepositories(tx, { onNotificationCreated: (n) => created.push(n) })),
     );
     for (const n of created) this.publisher.publish(n); // hanya setelah commit
     return result;
   }
   ```
   Repository non-transaksi di `container.ts` diberi `onNotificationCreated: (n) => hub.publish(n)`.
6. Tambah `notifications: NotificationRepository` ke `Repositories`.
7. Integration test UoW: notifikasi dibuat lalu `work` melempar → tidak ada baris dan tidak ada `publish`;
   sukses → satu `publish` setelah commit.

**Selesai jika:** migrasi `notifications` (baca SQL-nya, tanpa `DROP`); `bun run verify` hijau. Commit:
`feat(backend): fondasi notifikasi admin dan penyiar setelah commit`.

---

## 2. Tahap 2 — Backend: memicu notifikasi

Semua pembuatan notifikasi **di dalam `uow.run`** yang sama dengan kejadiannya, actor = actor kejadian
(`midtrans`, `guest:<email>`, `admin:<id>`, `system`).

| Use case | Perubahan |
|---|---|
| `order.payment.handle_notification` | Buat `order_paid` **hanya** di cabang yang mengubah `payment_status` dari bukan-paid menjadi paid (notifikasi Midtrans ganda tidak membuat notifikasi ganda) |
| `inquiry.message.submit` | Buat `inquiry_received` |
| `career.applicant.apply` | Buat `application_received` (judul job dari repo jobs; tanpa job → kalimat "general application") |
| `marketing.lead.create` | Saat ini tanpa UoW: ubah deps menjadi `{ uow, ids }` dan tulis lead + notifikasi di `uow.run` |
| `marketing.newsletter.subscribe` | Sama, UoW. Notifikasi **hanya** kalau `newsletter.createIfAbsent(...)` mengembalikan `true` (email yang sudah terdaftar tetap 200 tanpa notifikasi, 16 §2.2) |

### 2.1 Stok

1. `StockRepository` tambah `alertInfo(variantIds): Promise<Map<string, { sku; productName; minStockAlert }>>`
   (tanpa filter `deleted_at` varian supaya mutasi pembatalan varian terhapus tetap terbaca; produk soft delete
   tetap dibaca juga).
2. Helper `application/catalog/stock-movements.ts`:
   ```ts
   /** SATU-SATUNYA jalur menulis ledger stok dari application: mencatat mutasi + notifikasi stok. */
   export async function appendStockMovements(
     repos: Repositories,
     entries: NewStockMovement[],
     ctx: ActionContext,
     ids: IdGenerator,
   ): Promise<void> {
     const variantIds = [...new Set(entries.map((e) => e.variantId))];
     const before = await repos.stock.balances(variantIds);
     await repos.stock.append(entries, ctx.actor);
     const after = await repos.stock.balances(variantIds);
     const info = await repos.stock.alertInfo(variantIds);
     for (const alert of detectStockAlerts(variantIds, before, after, info)) {
       await repos.notifications.create(stockNotification(ids.next(), alert), ctx.actor);
     }
   }
   ```
3. Ganti **semua** pemanggilan `repos.stock.append(` di `apps/backend/src/application` (checkout, cancel order,
   POS/order sales, marketplace, PO receive, adjust, CSV stok, create/update produk & varian) dengan helper ini.
   Tambahkan `ids` ke deps use case yang belum punya. Setelah selesai,
   `grep -rn "stock.append(" apps/backend/src/application` hanya menemukan `stock-movements.ts`.
4. Test: checkout yang membuat stok 1 → 0 menghasilkan `stock_out`; adjust 10 → 4 dengan min 5 menghasilkan
   `stock_low`; restock 0 → 10 tidak menghasilkan notifikasi; checkout gagal (rollback) tidak menghasilkan apa pun.

### 2.2 Test lain

Satu test per baris tabel di atas (use case test dengan fake repo atau integration test yang sudah ada polanya):
notifikasi terbentuk dengan `type`, `requiredPermission`, `title`, `body`, `link` sesuai §0; webhook paid kedua
kali tidak menambah notifikasi; subscribe email yang sama dua kali hanya satu notifikasi.

**Selesai jika:** `bun run verify` hijau. Commit: `feat(backend): notifikasi untuk order dibayar, pesan, lamaran, stok, lead, dan newsletter`.

---

## 3. Tahap 3 — Backend: endpoint dan stream SSE

### 3.1 Use case (`application/notification/notification-use-cases.ts`)

Scope admin dibentuk dari sesi: `administratorId`, `permissions`, `adminCreatedAt` (tambahkan ke data sesi
admin kalau belum ada), `since = now − 30 hari`.

| `name` | Method & path | Aturan |
|---|---|---|
| `notification.notification.list` | GET `/api/admin/notifications?page=&limit=` | Default limit 20, maks 50, terbaru dulu, list envelope + `readAt` |
| `notification.notification.summary` | GET `/api/admin/notifications/summary` | `{ unread }` |
| `notification.notification.mark_read` | POST `/api/admin/notifications/:id/read` | Tidak terlihat oleh admin ini → `NotFoundError("notification not found")`. Sudah dibaca → idempoten, kembalikan `readAt` lama |
| `notification.notification.mark_all_read` | POST `/api/admin/notifications/read-all` | `{ updated: number }` |
| `notification.notification.stream` | GET `/api/admin/notifications/stream` | Lihat 3.2 |

Semua `requireAdmin: true`, tanpa permission tambahan. POST memakai CSRF seperti mutasi admin lain.

### 3.2 Stream

1. Use case `StreamNotificationsUseCase.execute({ scope, signal })` mengembalikan
   `AsyncIterable<{ event: "notification"; data: AdminNotificationDto } | { event: "ping" }>`:
   - Berlangganan ke `NotificationSubscriber`; listener hanya meneruskan notifikasi yang
     `scope.permissions.includes(n.requiredPermission)`.
   - Antrean internal; tunggu notifikasi atau 25 detik (lalu kirim `ping`).
   - Event pertama `ping` (supaya klien tahu koneksi terbuka).
   - Berhenti saat `signal` abort; **selalu** berhenti berlangganan di `finally`.
2. Controller memakai `sse()` dan handler generator Elysia (`elysia` 1.4; cek definisi `sse` di
   `node_modules/elysia/dist/utils.d.ts` dan contoh resminya. Kalau API berbeda dari asumsi ini, berhenti dan tanya).
   Header tambahan `Cache-Control: no-cache` dan `X-Accel-Buffering: no`. Signal = `request.signal`.
3. Koneksi dicatat sebagai log aksi `notification.notification.stream` (lewat `runAction` saat use case
   mengembalikan iterable). **Jangan** mencatat isi notifikasi ke log.
4. Baris pengecualian SSE sudah ada di tabel 00 §4.3 (K38). Jangan menambah pengecualian lain.
5. Test (`presentation/http/app.notification.test.ts`): list/summary/read/read-all sesuai scope (admin tanpa
   `inquiry.read` tidak melihat `inquiry_received`; notifikasi sebelum admin dibuat tidak terlihat; > 30 hari
   tidak terlihat); stream: buka koneksi, `hub.publish(...)`, baca chunk berisi `event: notification`; publish
   dengan permission yang tidak dimiliki tidak terkirim; batalkan request → `listenerCount()` kembali 0;
   tanpa sesi → 401 envelope.

**Selesai jika:** `bun run verify` hijau. Commit: `feat(backend): endpoint dan stream sse notifikasi admin`.

---

## 4. Tahap 4 — Webadmin: lonceng notifikasi

### 4.1 Lapisan data

- Port `application/ports/notification.port.ts`: `NotificationRepository` (`list(page, limit)`, `summary()`,
  `markRead(id)`, `markAllRead()`) dan `NotificationStream` (`connect(onNotification: (n) => void): () => void`).
- Adapter `infrastructure/repositories/http-notification.repository.ts` (axios `apiClient`) dan
  `infrastructure/notification/event-source-notification-stream.ts`:
  `new EventSource(\`${env.apiBaseUrl}/api/admin/notifications/stream\`, { withCredentials: true })`,
  `addEventListener("notification", ...)` → `JSON.parse`; fungsi kembalian memanggil `close()`. EventSource
  menyambung ulang sendiri saat jaringan putus; respons 401/204 menghentikannya (biarkan, tidak perlu retry manual).
- Use case tipis di `application/notification/` dan wiring di `container.ts`.
- Hook `presentation/hooks/notifications.ts`: `useNotificationSummary()`, `useNotificationList()` (infinite,
  aktif hanya saat popover terbuka), `useMarkNotificationRead()`, `useMarkAllNotificationsRead()`,
  `useNotificationStream()` (efek: connect saat admin login; tiap event → invalidate query key `["notifications"]`
  lalu `notify.info(n.body, n.title)`; disconnect saat unmount/logout).

### 4.2 Komponen `presentation/components/NotificationBell.tsx`

Menggantikan `Indicator` + `ActionIcon` lonceng di `AppLayout.tsx` (posisi dan ukuran ikon **sama**):

- `Indicator color="red" disabled={unread === 0} label={unread > 99 ? "99+" : unread} size={16}` membungkus
  `ActionIcon variant="light" size="lg"` + `IconBell size={20}`, `aria-label="Notifications"`.
- Klik → Mantine `Popover` `position="bottom-end" width={360} shadow="md"`:
  - Header: `Text fw={600}` "Notifications" + tombol `subtle` "Mark all as read" (disabled kalau unread 0).
  - `ScrollArea.Autosize mah={420}` daftar item: judul (`fw={500}`, `size="sm"`), isi (`size="xs" c="dimmed"`,
    maks 2 baris), waktu relatif (`dayjs` + plugin `relativeTime`, bahasa Inggris). Item belum dibaca
    berlatar `var(--mantine-color-blue-light)`.
  - Klik item → `markRead` (kalau belum dibaca) → `navigate(link)` → tutup popover.
  - Kosong → `Text size="sm" c="dimmed"` "No notifications yet". Masih ada halaman → tombol "Load more".
- `useNotificationStream()` dipanggil sekali di `AppLayout`.

### 4.3 Parity

1. `fixtures/new/_common.json`: `GET /api/admin/notifications/summary` → `{ data: { unread: 0 } }`,
   `GET /api/admin/notifications` → list kosong, `GET /api/admin/notifications/stream` → status **204**
   (EventSource berhenti, tidak menyambung ulang). Cek `mock-api.ts` mendukung status tanpa body; kalau tidak,
   tambahkan dukungannya.
2. `OLD_APP_PATCHES`: lonceng lama selalu menampilkan titik merah, app baru tidak saat unread 0:
   `{ decision: "K38", kind: "css", css: "header .mantine-Indicator-indicator{display:none!important}" }`.
3. Regresi `specs/webadmin/notifications.regression.ts` + fixture `fixtures/new/notifications-unread.json`
   (summary 3, list 4 item campuran dibaca/belum): lonceng dengan badge, popover terbuka, popover kosong.

### 4.4 E2E `e2e/notifications.spec.ts`

Tes berjalan di DB bersama: jangan mengandalkan angka absolut, pakai subjek unik dan selisih badge.

1. Login owner, buka `/`. Baca angka badge awal (0 kalau tidak ada). Kirim pesan kontak lewat `publicForm`
   (subjek unik) → **tanpa reload**, badge bertambah 1 (timeout 10 detik) dan toast tampil.
2. Buka lonceng → item `New contact message` dengan subjek unik → klik → URL `/messages/<id>`; badge berkurang 1.
3. "Mark all as read" → badge hilang.
4. Admin dengan role tanpa `inquiry.read` (pola pembuatan role/admin di `rbac.spec.ts`): kirim pesan kontak →
   badge admin itu tidak bertambah dalam 5 detik.

**Selesai jika:** `bun run verify` hijau; seluruh e2e webadmin hijau; `bun run parity` penuh hijau. Perbarui
status 20 di README. Commit: `feat(webadmin): lonceng notifikasi realtime`.

## 5. Checklist pengujian manual

- [ ] Bayar order di sandbox Midtrans → admin dengan `order.read` langsung melihat badge dan toast tanpa reload.
- [ ] Matikan backend lalu nyalakan lagi → lonceng tetap menerima notifikasi baru (EventSource tersambung ulang).
- [ ] Penyesuaian stok hingga habis → satu notifikasi `Out of stock`, bukan satu per mutasi berikutnya.
- [ ] Admin baru tidak melihat notifikasi lama sebelum akunnya dibuat.

## 6. Di Luar Scope (JANGAN dikerjakan)

- Multi-instance backend (Postgres `LISTEN/NOTIFY`), push notification browser, email notifikasi (09).
- Pengaturan per admin untuk memilih jenis notifikasi.
- Menghapus/arsip notifikasi lama (cukup jendela 30 hari).
