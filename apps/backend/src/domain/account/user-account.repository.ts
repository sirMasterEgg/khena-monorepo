export interface UserAccountSummary {
  id: string;
  name: string;
  email: string;
}

export interface UserAccountRepository {
  /** Id yang tidak ada dilewati. */
  findByIds(ids: string[]): Promise<UserAccountSummary[]>;
  /** true kalau nomor telepon (sudah ternormalisasi) dipakai user lain. */
  isPhoneTaken(phone: string, exceptUserId?: string): Promise<boolean>;
}
