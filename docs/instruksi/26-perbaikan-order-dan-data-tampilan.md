# 26 — Perbaikan Order, Penjualan, dan Data Tampilan Admin

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **25**.
- Sumber: uji browser owner 2026-12-11 (nomor temuan sama dengan 25 dan 27).
- Pola yang dipakai ulang: checkout [06](06-backend-checkout-order.md)/[17 §5](17-webclient-identik.md#5-tahap-5--checkout-dan-promo),
  dokumen cetak + POS [15](15-order-lanjutan.md), customer & diskon [14](14-customer-diskon.md), dashboard
  [16 §3](16-cms-karier-pesan-dashboard.md#3-tahap-3--backend-dashboard), divergensi parity
  [18 §1](18-storefront-jujur-katalog-data-situs.md#1-tahap-1--harness-parity-divergensi-dan-baseline-regresi).
- Keputusan owner: K15, K19, K50, **K51, K52** ([00 §13.3](00-aturan-global.md#133-keputusan-tambahan-2026-12-11-berlaku-untuk-instruksi-1827)).

## 0. Ringkasan

| # | Temuan | Akar masalah (sudah diverifikasi) | Tahap |
|---|---|---|---|
| 4 | Checkout meloloskan telepon "12ab" di langkah Details, lalu gagal saat bayar dengan pesan umum | Skema client `checkout-flow.tsx` hanya `min(1).max(20)`; backend `order.schemas.ts` memakai pola `^\+?[0-9\s-]{8,20}$` | 1 |
| 5 | Invoice pelanggan mencetak catatan **internal** order | `OrderInvoiceDto.note` diisi `orders.note` (catatan admin) dan dirender `PrintDocumentModal.tsx` | 2 |
| 6 | Struk POS: "Cashier: admin:01a2…" | `pos-use-cases.ts` fallback `actorToString(ctx.actor)`; webadmin tidak mengirim `cashierName` | 2 |
| 10 | Dashboard Recent Orders / Pending Tasks menampilkan ISO mentah `2026-12-11T09:53:51.807Z` | `RecentOrdersCard.tsx` merender `{order.orderDate}` langsung | 3 |
| 11 | Stocks → Recent activity: kolom "By" berisi `admin:…`/`user:…` dan bertumpuk dengan "When" | DTO aktivitas hanya membawa string actor; kolom tanpa batas lebar | 3 |
| 12 | Angka tidak konsisten antarhalaman | Lihat tahap 4 | 4 |

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K51:** invoice mencetak **catatan pengiriman pembeli** (`orders.delivery_notes`, label `Delivery notes`) bila ada.
  Catatan internal admin (`orders.note`) **tidak pernah** tercetak di dokumen untuk pelanggan.
- **K52:** statistik customer tetap dihitung dari order **completed** (aturan 14, dipakai segmen). Label di UI
  diganti supaya jujur: `Completed Orders` dan `Lifetime Value` diberi keterangan `From completed orders`.
- Nama pelaku di UI admin: `admin:<id>` → nama administrator, `user:<id>` → nama user (atau email bila nama kosong),
  `guest:<email>` → email, `system` → `System`, `midtrans` → `Midtrans`. Actor yang tidak ditemukan (mis. admin
  terhapus) → string aslinya. Kolom audit di DB **tidak** berubah (K15).

---

## 1. Tahap 1 — Validasi telepon checkout (#4)

1. Satu sumber pola: `packages/shared` ekspor `CHECKOUT_PHONE_PATTERN = "^\\+?[0-9\\s-]{8,20}$"` (string, supaya bisa
   dipakai TypeBox dan `new RegExp`). Backend `order.schemas.ts` (dan skema lain yang memakai pola yang sama untuk
   checkout/order offline — cari dengan grep) memakainya.
2. Webclient `checkout-flow.tsx`: `phone` → `.regex(new RegExp(CHECKOUT_PHONE_PATTERN), "Enter a valid phone number")`.
3. Respons 422 checkout yang menyebut field (`presentation/lib/checkout-errors.ts`): kalau properti error menunjuk
   field form (`phone`, `email`, `postalCode`, …), tampilkan di field itu dan kembali ke langkah Details, bukan
   hanya pesan umum. Pelajari bentuk error validasi envelope backend (00 §4) sebelum memetakan.
4. E2E `e2e/checkout-errors.spec.ts`: telepon `12ab` → error di field pada langkah Details, tidak bisa lanjut Review.

**Selesai jika:** `bun run verify` hijau; e2e webclient hijau; parity checkout hijau (pesan error validasi baru
mengikuti gaya yang sama; kalau screenshot validasi berbeda, catat divergensi K50). Commit:
`fix(webclient): validasi telepon checkout sama dengan backend`.

---

## 2. Tahap 2 — Dokumen cetak dan struk POS (#5, #6)

1. **Invoice (K51):** DTO invoice (`@khena/shared`) ganti `note` → `deliveryNotes: string | null`, isi dari
   `orders.delivery_notes` di `order-admin-use-cases.ts` (use case `order.order.invoices`). `PrintDocumentModal.tsx`:
   label `Delivery notes:` dan hanya dirender bila ada. Test backend: order dengan `note` internal dan
   `delivery_notes` → invoice hanya memuat delivery notes. Fixture parity dokumen cetak diperbarui.
2. **Kasir POS (#6):** `CreatePosOrderUseCase`: `cashierName` = `input.cashierName?.trim()` kalau ada; kalau tidak dan
   actor `admin`, baca nama dari `administrators.findById(actor.id)`; selain itu `"Staff"`. Jangan lagi memakai
   `actorToString`. Test: tanpa `cashierName` → nama admin; admin tidak ditemukan → `Staff`.
3. E2E webadmin: `orders.spec.ts` — isi Notes internal, buka preview invoice → teks catatan internal **tidak** ada;
   `pos.spec.ts` — struk menampilkan `Cashier: <nama admin owner>`.

**Selesai jika:** `bun run verify` hijau; e2e webadmin hijau; parity orders/pos hijau. Commit:
`fix(backend): invoice tanpa catatan internal dan nama kasir pos`.

---

## 3. Tahap 3 — Tanggal mentah dan nama pelaku (#10, #11)

1. **Tanggal (#10):** `RecentOrdersCard.tsx` dan daftar di `PendingTasksPage.tsx`/`PendingTasksCard.tsx` memakai
   helper format tanggal yang sudah ada di `pages/dashboard/format.ts` (atau helper format tanggal webadmin lain;
   jangan membuat format baru). Cari render ISO mentah lain:
   `grep -rnE "\{[a-zA-Z.]*(At|Date)\}" apps/webadmin/src/presentation/pages --include=*.tsx` lalu perbaiki yang
   menampilkan string ISO ke pengguna.
2. **Nama pelaku (#11):**
   - Application helper `application/access/resolve-actor-names.ts`: menerima daftar string actor, mengelompokkan
     per tipe, membaca nama sekaligus (`administrators.findByIds`, `userAccounts.findByIds` — tambahkan method
     repository kalau belum ada), mengembalikan `Map<actorString, displayName>` sesuai aturan di §0.
   - Use case aktivitas stok (`/admin/stocks/adjustments/activity`) menambah `byName` di DTO (field `by` tetap ada).
   - Webadmin Stocks: kolom "By" menampilkan `byName`; tabel diberi lebar kolom tetap/`whiteSpace: "nowrap"` +
     ellipsis supaya "By" dan "When" tidak bertumpuk (cek pada lebar 1440 dan 1280).
   - Cari tempat lain yang menampilkan string actor mentah ke admin (`grep -rn "createdBy\|updatedBy\|\.by}" apps/webadmin/src/presentation`)
     dan terapkan `byName` dengan pola yang sama bila endpoint-nya mengirim actor.
   - Test backend untuk helper (tiap tipe actor + tidak ditemukan).
3. Parity: fixture dashboard/stocks yang memuat tanggal/actor disesuaikan; kalau tampilan berbeda dari backpanel lama,
   catat divergensi K50 (teks tanggal lama berupa ISO → `OLD_APP_PATCHES` tidak praktis; mask sel tanggal/actor di
   spec parity terkait dan buat regresi).

**Selesai jika:** `bun run verify` hijau; e2e webadmin hijau; `bun run parity` penuh hijau. Commit:
`fix(webadmin): format tanggal dan nama pelaku di dashboard dan stocks`.

---

## 4. Tahap 4 — Angka yang tidak konsisten (#12)

Kerjakan per butir; untuk butir (b) dan (d) **reproduksi dulu** dengan test sebelum mengubah kode.

| Butir | Gejala | Fakta kode | Perbaikan |
|---|---|---|---|
| (a) | Products "Out of stocks 0" vs Stocks/Pending Tasks "Out of stock 1" | Products menghitung **produk** yang total stok semua variannya ≤ 0 (`drizzle-product.repository.ts`); Stocks/Pending menghitung **varian** | Bukan bug hitung, tetapi label menyesatkan. Products: tooltip/keterangan `Products with no stock in any variant`; Stocks & Pending Tasks: label `Variants out of stock` / `Variants running low`. Divergensi teks K50 lewat `OLD_APP_PATCHES` |
| (b) | Discounts "Total redemptions 1" vs baris QA10 "Used 0" | Keduanya memakai filter yang sama (order tidak terhapus, status ≠ cancelled); DB uji menunjukkan QA10 dipakai 1 order shipped → seharusnya `used = 1` | Tulis integration test `list` diskon dengan satu order memakai kode itu → `used = 1`. Kalau test **gagal**, perbaiki query `usedExpr` (`drizzle-discount.repository.ts`). Kalau test **lulus**, penyebabnya cache frontend: invalidate query key diskon setiap order dibuat/dibatalkan/diubah status (webadmin) dan pastikan halaman Discounts refetch saat dibuka |
| (c) | Customer "Total Orders 0" padahal riwayat berisi 1 order | Statistik hanya bertambah saat order **completed** (14 §1.3) | K52: label `Completed Orders` dan keterangan `From completed orders` di bawah Lifetime Value, di daftar dan detail customer. Header CSV export **tidak** diubah (kontrak lama) |
| (d) | Badge sidebar Orders "4" vs tab Awaiting "5" | Badge = jumlah `status=pending` (`usePendingOrderCount`, `hooks/orders.ts`) | Cari definisi tab "Awaiting" di halaman Orders; badge **harus** memakai filter yang sama persis (satu konstanta query dipakai keduanya). Test e2e: angka badge = jumlah di tab Awaiting |

**Selesai jika:** `bun run verify` hijau; e2e webadmin hijau; `bun run parity` penuh hijau. Perbarui status 26 di
README. Commit: `fix(webadmin): angka statistik konsisten antarhalaman`.

## 5. Checklist pengujian manual

- [ ] Checkout dengan telepon huruf → ditolak di langkah Details.
- [ ] Invoice order dengan catatan internal tidak memuat catatan itu.
- [ ] Struk POS menampilkan nama admin.
- [ ] Recent activity Stocks menampilkan nama, kolom tidak bertumpuk.
- [ ] Badge Orders sama dengan tab Awaiting.

## 6. Di Luar Scope (JANGAN dikerjakan)

- Mengubah definisi statistik customer (K52) atau header CSV customer.
- Mengubah kolom audit `created_by`/`updated_by`.
