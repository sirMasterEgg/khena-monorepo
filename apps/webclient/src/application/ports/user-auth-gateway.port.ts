export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
}

export interface UserAuthGateway {
  /** Hook React: sesi user saat ini (null kalau belum login). */
  useSession(): { user: UserProfile | null; isPending: boolean };
  signUp(
    input: { name: string; email: string; phone: string; password: string },
    captchaToken: string,
  ): Promise<void>;
  signIn(email: string, password: string, captchaToken: string): Promise<void>;
  signOut(): Promise<void>;
  updateProfile(input: { name?: string; phone?: string }): Promise<void>;
  changePassword(input: {
    currentPassword: string;
    newPassword: string;
    revokeOtherSessions: boolean;
  }): Promise<void>;
  /** Kirim tautan reset ke email (selalu sukses untuk email apa pun, supaya akun tidak terbongkar). */
  requestPasswordReset(email: string, redirectTo: string, captchaToken: string): Promise<void>;
  resetPassword(token: string, newPassword: string): Promise<void>;
}
