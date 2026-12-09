/**
 * Operasi tulis ke tabel better-auth ADMIN yang dilakukan kode kita sendiri: membuat,
 * mengubah, dan menghapus akun login dari modul Administrator. Pembuatan akun harus satu
 * transaksi dengan `administrators`, padahal API better-auth tidak bisa ikut transaksi kita.
 * Login, logout, sesi, dan ganti password sendiri tetap dikerjakan better-auth.
 */
export interface AdminLoginRepository {
  /** Buat user + akun credential. Mengembalikan id user better-auth. */
  createLogin(input: { name: string; email: string; passwordHash: string }): Promise<string>;
  /** Salin perubahan nama/email dari `administrators` ke user better-auth. */
  updateProfile(userId: string, patch: { name?: string; email?: string }): Promise<void>;
  updatePassword(userId: string, passwordHash: string): Promise<void>;
  /** Putus semua sesi login user ini (logout paksa di semua perangkat). */
  deleteSessions(userId: string): Promise<void>;
  /** Hapus permanen akun login. Sesi ikut terhapus dan administrators.auth_user_id jadi NULL. */
  deleteLogin(userId: string): Promise<void>;
}
