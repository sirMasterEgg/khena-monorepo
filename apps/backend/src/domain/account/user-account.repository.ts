export interface UserAccountRepository {
  /** true kalau nomor telepon (sudah ternormalisasi) dipakai user lain. */
  isPhoneTaken(phone: string, exceptUserId?: string): Promise<boolean>;
}
