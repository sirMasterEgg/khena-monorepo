# 19 — Webadmin: Settings Satu Menu, Profile, dan Users and Roles

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- Instruksi yang harus sudah selesai: **18** (harness divergensi + regresi, 18 §1).
- Pola yang dipakai ulang: administrator & better-auth admin [04](04-backend-auth-rbac.md), use case
  `access.administrator.update` (sinkron nama ke `admin_auth_users` lewat `adminLogins.updateProfile`),
  halaman Users & Roles + Settings placeholder [16 §5](16-cms-karier-pesan-dashboard.md#5-tahap-5--webadmin-dashboard-users--roles-settings-akun),
  navigasi [10 §2.3](10-fondasi-paritas-ui.md#23-navigasi-presentationcomponentsnav-itemsts).
- Keputusan owner: K22 (isi Settings tetap placeholder), K31, **K36, K37**.

## 0. Ringkasan

| Sebelum | Sesudah |
|---|---|
| Grup sidebar SETTING berisi 5 item: General, Payments, Integrations, Shipping & Returns, Users & Roles | Grup SETTING berisi **satu** item "Settings" (`/settings`) |
| Halaman placeholder `/settings/{general,payments,integrations,shipping}` + `/settings/users[/:tab]` | Satu halaman `SettingsPage` dengan tab datar `/settings/:tab` |
| Menu dropdown "Profile" dan "Users and Roles" tidak berfungsi; "Change Password" → `/account/password` | "Profile" → `/profile` (nama + ganti password); "Users and Roles" → tab Users/Roles; item "Change Password" dihapus |

Tab Settings (urutan, label, permission):

| `:tab` | Label | Isi | Tampil jika |
|---|---|---|---|
| `general` | General | Panel "Coming soon" | semua admin |
| `payments` | Payments | Panel "Coming soon" | semua admin |
| `integrations` | Integrations | Panel "Coming soon" | semua admin |
| `shipping` | Shipping & Returns | Panel "Coming soon" | semua admin |
| `users` | Users | `UsersTab` yang sudah ada | `administrator.read` |
| `roles` | Roles | `RolesTab` yang sudah ada | `role.read` |

### Keputusan yang sudah disepakati (dari owner, jangan diubah)

- **K36:** Settings satu menu, tab datar seperti tabel di atas. Isi General/Payments/Integrations/Shipping tetap
  placeholder (K22, isi nyata di 09).
- **K37:** Profile admin: nama bisa diubah; email dan role **read-only**; form ganti password ada di halaman
  Profile. Tidak ada permission khusus (setiap admin yang login boleh mengubah profilnya sendiri).

---

## 1. Tahap 1 — Backend: endpoint profil admin

1. Use case `apps/backend/src/application/access/update-my-profile.use-case.ts`, `name = "access.profile.update"`:
   - Input `{ administratorId, name }` (id dari sesi, **bukan** dari body).
   - Validasi nama sama persis dengan aturan nama di `update-administrator.use-case.ts`/skema controller
     administrator (trim, panjang). Jangan membuat aturan baru.
   - Dalam `uow.run`: update `administrators.name` + `adminLogins.updateProfile(authUserId, { name })` (pola
     `UpdateAdministratorUseCase`). Admin tanpa `authUserId` → `BusinessRuleError("administrator has no login")`.
   - Return bentuk yang sama dengan `GET /api/admin/auth/me` (pakai use case/mapper `getMe` yang ada).
2. Controller baru `presentation/http/modules/access/admin-profile.controller.ts`, prefix `/admin/profile`:
   `PATCH /` body `{ name }`, `requireAdmin: true`, envelope `dataEnvelope(meSchema)`. CSRF mengikuti mekanisme
   mutasi admin yang sudah ada (lihat `admin-administrator.controller.ts`). **Jangan** taruh di `/admin/auth/*`
   (prefix itu pengecualian envelope better-auth, 00 §4.3).
3. Test: nama berubah di kedua tabel; actor `admin:<id>` di `updated_by`; tanpa login 401; tanpa CSRF 403;
   nama kosong ditolak; body berisi `email`/`roleId` diabaikan (skema `t.Object` tanpa field itu).

**Selesai jika:** `bun run verify` hijau. Tidak ada migrasi. Commit: `feat(backend): endpoint ubah profil admin`.

---

## 2. Tahap 2 — Webadmin: Settings satu menu

1. `presentation/components/nav-items.ts`: grup `SETTING` diganti satu item
   `{ label: "Settings", icon: IconSettings, path: "/settings", permissions: [] }`. Hapus import ikon yang
   tidak terpakai.
2. Ekstrak isi visual `PlaceholderPage` (blok "Coming soon" di bawah header) ke
   `pages/placeholder/ComingSoonPanel.tsx`; `PlaceholderPage` memakai komponen itu (tampilan halaman error
   404/Forbidden **tidak boleh** berubah).
3. `pages/settings/SettingsPage.tsx` (gunakan `UsersRolesPage.tsx` sebagai template gaya, lalu hapus file itu):
   - `PageHeader` title `Settings`, subtitle `Manage store settings, users, and roles`.
   - Mantine `Tabs` dengan gaya tab `UsersRolesPage`; daftar tab dari tabel §0, disaring permission.
   - `:tab` tidak dikenal → `<Navigate to="/settings/general" replace />`; tab dikenal tapi tanpa permission →
     `<Navigate to="/forbidden" replace />`.
   - Ganti tab → `navigate("/settings/<tab>")`. `usePageTitle` mengikuti label tab aktif.
4. `presentation/app/router.tsx`:
   - Hapus `PLACEHOLDER_ROUTES` dan route `/settings/users`, `/settings/users/:tab`, `/settings/administrators`
     yang lama.
   - Tambah: `/settings` → `Navigate /settings/general`; `/settings/:tab` → `SettingsPage` (tanpa
     `RequirePermission` di route, karena tab General untuk semua admin; pemeriksaan per tab di halaman).
   - Redirect kompatibilitas: `/settings/users/roles` → `/settings/roles`; `/settings/administrators` →
     `/settings/users`.
5. Pastikan menu "Settings" aktif di semua `/settings/*` (logika `isActive` di `AppLayout.tsx` sudah menangani prefix; cek).

### 2.1 Parity (K36)

1. `OLD_APP_PATCHES` (sidebar backpanel lama, `scope: "nav"`):
   ```ts
   { decision: "K36", scope: "nav", kind: "replace", text: "General", with: "Settings" },
   { decision: "K36", scope: "nav", kind: "hide", contains: "Payments", closest: ".mantine-NavLink-root" },
   { decision: "K36", scope: "nav", kind: "hide", contains: "Integrations", closest: ".mantine-NavLink-root" },
   { decision: "K36", scope: "nav", kind: "hide", contains: "Shipping & Returns", closest: ".mantine-NavLink-root" },
   { decision: "K36", scope: "nav", kind: "hide", contains: "Users & Roles", closest: ".mantine-NavLink-root" },
   ```
   Cek di DevTools bahwa sidebar lama dirender di `<nav>` dan item memakai kelas `.mantine-NavLink-root`;
   sesuaikan kalau beda. Hasilnya: sidebar lama dan baru identik di setiap screenshot webadmin.
2. `specs/webadmin/shell.parity.ts`: halaman `/settings/general` kini berbeda di kedua app. Ganti ke halaman
   yang ada di kedua app dan isinya sama dengan fixture yang tersedia (coba `/pending-tasks` dengan skenario
   `dashboard-empty`). Kalau tidak ada yang identik, berhenti dan tanya.
3. `specs/webadmin/users.parity.ts` → pindahkan keempat test ke `specs/webadmin/settings.regression.ts`
   (route baru `/settings/users`, `/settings/roles`), tambah test tab `general`. Hapus folder
   `__screenshots__/users.parity.ts/`. Buat baseline regresi (18 §1.3 butir 4).

### 2.2 E2E

- `e2e/users.spec.ts`: route dan selector disesuaikan (`/settings/users`, `/settings/roles`, tab `Users`/`Roles`).
- `e2e/rbac.spec.ts`: hapus `"Users & Roles"` dari daftar menu tersembunyi; tambahkan: admin tanpa
  `administrator.read` dan `role.read` melihat menu `Settings`, tidak melihat tab `Users`/`Roles`, dan membuka
  `/settings/users` berakhir di `/forbidden`.

**Selesai jika:** `bun run verify` hijau; seluruh e2e webadmin hijau; `bun run parity` penuh hijau. Commit:
`feat(webadmin): settings menjadi satu menu dengan tab`.

---

## 3. Tahap 3 — Webadmin: Profile dan dropdown akun

1. Ekstrak form di `pages/account/ChangePasswordPage.tsx` ke `pages/account/ChangePasswordForm.tsx` (tanpa
   `PageHeader`). Hapus `ChangePasswordPage.tsx`.
2. Hook + port + adapter: `updateMyProfile(name)` → `PATCH /api/admin/profile` (pola `http-access.repository.ts`
   dan `hooks/access.ts`). Sukses → perbarui data sesi di `session.store.ts` dengan respons (nama di header
   langsung berubah) dan `notify.success("Profile updated")`.
3. `pages/account/ProfilePage.tsx`, route `/profile`:
   - `PageHeader` title `Profile`, subtitle `Manage your account details and password`.
   - `Paper` "Account details": `TextInput` Name (zod: wajib, panjang sama dengan backend), `TextInput` Email
     `readOnly`, `Badge` role, tombol `Save changes` (disabled kalau tidak ada perubahan).
   - `Paper` "Change password": `ChangePasswordForm`.
   - Gaya mengikuti `UserFormModal.tsx` (sama seperti halaman password di 16 §5 butir 4).
4. Router: `/profile` → `ProfilePage`; `/account/password` → `<Navigate to="/profile" replace />`.
5. `AppLayout.tsx` dropdown akun:
   - `Profile` → `navigate("/profile")`.
   - `Users and Roles` → `navigate(can("administrator.read") ? "/settings/users" : "/settings/roles")`;
     item **tidak dirender** kalau admin tidak punya `administrator.read` maupun `role.read`.
   - Hapus item `Change Password` (dropdown kembali sama dengan backpanel lama: Profile, Users and Roles, Logout).
6. Regresi: `specs/webadmin/profile.regression.ts` (halaman Profile dengan fixture `shell`).
7. E2E `e2e/profile.spec.ts`: ubah nama → nama di header berubah tanpa reload, lalu kembalikan; ganti password
   lalu login ulang dengan password baru, lalu kembalikan (pindahkan test ganti password dari spec lama kalau
   ada, jangan duplikasi); dropdown "Users and Roles" membuka `/settings/users`; `/account/password` diarahkan ke `/profile`.

**Selesai jika:** `bun run verify` hijau; seluruh e2e webadmin hijau; `bun run parity` penuh hijau. Perbarui
status 19 di README. Commit: `feat(webadmin): halaman profile dan menu users and roles`.

## 4. Checklist pengujian manual

- [ ] Sidebar hanya punya satu item di grup SETTING; semua tab bisa dibuka sesuai permission.
- [ ] Bookmark lama `/settings/users/roles` dan `/account/password` tetap berfungsi (redirect).
- [ ] Ubah nama di Profile → nama di header dan di daftar Users ikut berubah.

## 5. Di Luar Scope (JANGAN dikerjakan)

- Isi nyata tab General, Payments, Integrations, Shipping & Returns (09).
- Mengubah email atau role sendiri, foto profil.
