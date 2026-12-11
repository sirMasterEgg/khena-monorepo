# 21 — Diskon Sasaran VIP Customers dan Newsletter Subscribers

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **20**.
- Pola yang dipakai ulang: mesin promo satu-satunya `domain/promo/evaluate-promo.ts` +
  `application/promo/evaluate-promo-for-cart.ts` [14 §2](14-customer-diskon.md#2-tahap-2--backend-diskon-dan-promo),
  segmen customer [14 §0](14-customer-diskon.md#0-ringkasan) (`VIP_LIFETIME_VALUE` di `domain/customer/customer.ts`),
  order offline POS/order sales [15](15-order-lanjutan.md), newsletter [16 §2](16-cms-karier-pesan-dashboard.md#2-tahap-2--backend-karier-pesan-lead-newsletter),
  kolom promo checkout [17 §5](17-webclient-identik.md#5-tahap-5--checkout-dan-promo).
- Keputusan owner: K19, **K39**. Ini menyelesaikan sebagian 09 usulan 19 (sasaran `vip_customer`/`newsletter_subscribers`).

## 0. Ringkasan

| Sasaran | Sekarang | Sesudah (K39) |
|---|---|---|
| `vip_customer` | Selalu "not applicable" | Eligible = seluruh subtotal **jika** order punya customer dan `customer.lifetime_value ≥ VIP_LIFETIME_VALUE` (Rp100.000.000, sama dengan segmen `vip`). Webclient: hanya user **login** (guest tidak punya customer). POS/order sales: customer yang dipilih admin |
| `newsletter_subscribers` | Selalu "not applicable" | Eligible = seluruh subtotal **jika** email pembeli (lowercase, trim) terdaftar dan belum dihapus di `newsletter_subscribers`. Webclient: email di form checkout (login atau guest). POS/order sales: email customer yang dipilih |

Tidak memenuhi → error yang sudah ada `promo code is not applicable to this order`. Tidak ada tabel atau
migrasi baru.

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K39:** aturan pada tabel di atas. Segmen VIP memakai ambang yang **sama** dengan segmen customer (satu
  konstanta). Newsletter dicocokkan dengan email, bukan dengan akun.

---

## 1. Tahap 1 — Backend

1. `domain/customer/customer.ts`: ekspor fungsi `isVipLifetimeValue(lifetimeValue: number): boolean` (dipakai
   juga oleh `resolveCustomerSegment` supaya ambang hanya di satu tempat).
2. `domain/promo/evaluate-promo.ts`:
   - `EvaluatePromoInput` dan input `eligibleSubtotal` tambah `isVipCustomer: boolean` dan
     `isNewsletterSubscriber: boolean`.
   - `case "vip_customer": return input.isVipCustomer ? subtotal : 0;`
     `case "newsletter_subscribers": return input.isNewsletterSubscriber ? subtotal : 0;`
     Hapus komentar "belum berlaku". `default` tetap 0.
3. `NewsletterRepository`: tambah `isSubscribed(email: string): Promise<boolean>` (email dinormalisasi
   lowercase + trim di dalam method; filter `deleted_at is null`).
4. `application/promo/evaluate-promo-for-cart.ts`:
   - Parameter pertama menjadi `repos: { discounts; customers; newsletter }`; input tambah `email: string | null`.
   - Hanya kalau `discount.appliesToType === "vip_customer"` dan `customerId` ada → baca customer
     (`customers.findById`) → `isVipLifetimeValue(customer.lifetimeValue)`.
   - Hanya kalau `appliesToType === "newsletter_subscribers"` dan `email` ada → `newsletter.isSubscribed(email)`.
   - Sasaran lain tidak membaca customer/newsletter (jangan menambah query untuk setiap promo).
5. Pemanggil:
   | Pemanggil | `customerId` | `email` |
   |---|---|---|
   | `promo.promo.validate` | customer tertaut user login (sudah ada) | `input.email ?? null` (baru, lihat butir 6) |
   | `order.checkout.create` | sudah ada (di dalam UoW) | email checkout yang sudah dinormalisasi |
   | order offline (`create-offline-order.ts`, POS & order sales) | `p.customerId` | email customer terpilih (baca `customers.findById` kalau `customerId` ada), selain itu `null` |
6. `promo.controller.ts`: body tambah `email: t.Optional(t.String({ format: "email", maxLength: 320 }))`.
   `ValidatePromoInput` tambah `email?: string`. Tidak membuat customer/subscriber (validasi hanya membaca).
7. Test:
   - Domain: kedua sasaran benar/salah; nilai percentage/fixed/free_shipping tetap dihitung dari eligible subtotal.
   - `isVipLifetimeValue`: 99.999.999 false, 100.000.000 true; test segmen yang sudah ada tetap hijau.
   - Use case validate: VIP guest → not applicable; VIP user login dengan customer LTV ≥ 100 jt → berlaku;
     newsletter dengan email terdaftar (huruf besar/kecil berbeda) → berlaku; email subscriber yang sudah dihapus
     → not applicable; tanpa email → not applicable.
   - Checkout: promo newsletter guest berlaku dan `discount_amount` tersimpan; POS dengan customer VIP berlaku.

**Selesai jika:** `bun run verify` hijau. Commit: `feat(backend): diskon sasaran vip customer dan newsletter subscriber`.

---

## 2. Tahap 2 — Webclient dan webadmin

1. Webclient: `validatePromo` (use case + `HttpOrderRepository`) menerima `email?` dan mengirimkannya.
   `promo-code-field.tsx` mengirim email dari nilai form checkout (langkah review sudah punya email; kalau
   ternyata kolom promo bisa dipakai sebelum email diisi, kirim hanya kalau email valid). Saat email berubah
   setelah promo diterapkan, promo yang aktif divalidasi ulang atau dilepas (pilih yang sudah dipakai pola
   perubahan keranjang di `checkout-flow.tsx`).
2. Webclient e2e `e2e/checkout-promo.spec.ts` (pakai helper admin dari 18 §2.3):
   - Buat diskon `newsletter_subscribers` (kode unik), subscribe email unik lewat `POST /api/newsletter/subscribe`.
   - Guest checkout dengan email itu → promo berlaku dan order tercatat dengan `Discount`.
   - Guest checkout dengan email lain → pesan promo tidak berlaku tampil, total tidak berubah.
   - Diskon `vip_customer` dipakai guest → pesan promo tidak berlaku. (Skenario VIP berhasil cukup di unit test
     backend karena butuh customer dengan LTV ≥ 100 jt.)
3. Webadmin `DiscountModal.tsx`: saat sasaran `vip_customer` atau `newsletter_subscribers` dipilih, `Select`
   sasaran memakai prop `description`:
   - VIP: `Customers with a lifetime value of at least Rp 100.000.000. Online buyers must be signed in.`
   - Newsletter: `Buyers whose email is subscribed to the newsletter.`
   Sasaran lain tanpa description (tampilan parity modal tidak berubah). Format rupiah memakai helper format yang
   sudah ada kalau tersedia.
4. Webadmin e2e `e2e/discounts.spec.ts`: pilih sasaran VIP → teks description tampil.

**Selesai jika:** `bun run verify` hijau; e2e webclient dan webadmin hijau; `bun run parity` penuh hijau.
Perbarui status 21 di README. Commit:
`feat(webclient): promo newsletter memakai email checkout`.

## 3. Checklist pengujian manual

- [ ] Promo newsletter: email terdaftar berhasil, email lain gagal dengan pesan yang jelas.
- [ ] Customer dengan LTV ≥ Rp100 jt login → promo VIP berhasil; guest → gagal.
- [ ] POS dengan customer VIP terpilih → promo VIP berhasil.

## 4. Di Luar Scope (JANGAN dikerjakan)

- Kode promo otomatis untuk subscriber baru, email promo (butuh layanan email, instruksi 23).
- Segmen lain (`loyal`, `new`) sebagai sasaran diskon.
