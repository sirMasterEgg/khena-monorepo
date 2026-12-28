/** Memastikan request form publik berasal dari browser manusia (K62). Token hanya berlaku satu kali. */
export interface CaptchaVerifier {
  /**
   * Selesai tanpa nilai kalau token sah. Melempar `CaptchaFailedError` (token kosong/ditolak) atau
   * `CaptchaUnavailableError` (layanan verifikasi tidak bisa dipakai; request tetap ditolak, K64).
   */
  verify(token: string | null): Promise<void>;
}
