import type { MeDto } from "@khena/shared";

export interface AuthGateway {
  /** Gagal → AppError. */
  signIn(email: string, password: string, captchaToken: string): Promise<void>;
  signOut(): Promise<void>;
  changePassword(input: {
    currentPassword: string;
    newPassword: string;
    revokeOtherSessions: boolean;
  }): Promise<void>;
  /** 401 → null. */
  getMe(): Promise<MeDto | null>;
  refreshCsrf(): Promise<void>;
}
