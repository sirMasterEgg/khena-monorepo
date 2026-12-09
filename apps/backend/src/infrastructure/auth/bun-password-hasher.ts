import type { PasswordHasher } from "../../application/ports/password-hasher.port";

/**
 * Satu-satunya tempat algoritma hash password ditentukan (A4 instruksi 01).
 * Dipakai better-auth admin (sign-in, change-password) DAN use case
 * administrator (buat admin / set password), supaya hash yang ditulis kode
 * kita selalu bisa diverifikasi better-auth, dan sebaliknya.
 */
export class BunPasswordHasher implements PasswordHasher {
  hash(password: string): Promise<string> {
    return Bun.password.hash(password);
  }

  verify(data: { hash: string; password: string }): Promise<boolean> {
    return Bun.password.verify(data.password, data.hash);
  }
}
