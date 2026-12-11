import {
  isAcceptablePassword,
  isValidEmail,
  isValidName,
  isValidPhone,
  normalizeEmail,
  normalizePhone,
} from "../../domain/account/user-account";
import type { UserAccountRepository } from "../../domain/account/user-account.repository";
import { BusinessRuleError, ConflictError } from "../../domain/shared/errors";

export interface NormalizedSignUp {
  name: string;
  email: string;
  phone: string;
}

export interface NormalizedProfileUpdate {
  name?: string;
  phone?: string;
}

function asRecord(body: unknown): Record<string, unknown> {
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
}

/**
 * Aturan sign-up dan ubah profil user. BUKAN use case: dipanggil hook better-auth,
 * bukan controller. Aksi auth dicatat oleh wrapper di presentation (better-auth.routes).
 */
export class UserAccountPolicy {
  constructor(private readonly deps: { accounts: UserAccountRepository }) {}

  async validateSignUp(body: unknown): Promise<NormalizedSignUp> {
    const { name, email, password, phone } = asRecord(body);
    if (typeof name !== "string" || !isValidName(name)) throw new BusinessRuleError("invalid name");
    if (typeof email !== "string" || !isValidEmail(email)) {
      throw new BusinessRuleError("invalid email");
    }
    if (typeof password !== "string" || !isAcceptablePassword(password)) {
      throw new BusinessRuleError(
        "password must be 8-128 characters and contain letters and numbers",
      );
    }
    if (typeof phone !== "string" || !isValidPhone(phone)) {
      throw new BusinessRuleError("invalid phone");
    }
    const normalizedPhone = normalizePhone(phone);
    if (await this.deps.accounts.isPhoneTaken(normalizedPhone)) {
      throw new ConflictError("phone already exists");
    }
    return { name: name.trim(), email: normalizeEmail(email), phone: normalizedPhone };
  }

  /** Kekuatan password baru saat reset dan ganti password (aturan sama dengan sign-up). */
  validateNewPassword(password: unknown): void {
    if (typeof password !== "string" || !isAcceptablePassword(password)) {
      throw new BusinessRuleError(
        "password must be 8-128 characters and contain letters and numbers",
      );
    }
  }

  async validateProfileUpdate(body: unknown, userId: string): Promise<NormalizedProfileUpdate> {
    const fields = asRecord(body);
    if (Object.keys(fields).some((key) => key !== "name" && key !== "phone")) {
      throw new BusinessRuleError("only name and phone can be updated");
    }
    const result: NormalizedProfileUpdate = {};
    if (fields.name !== undefined) {
      if (typeof fields.name !== "string" || !isValidName(fields.name)) {
        throw new BusinessRuleError("invalid name");
      }
      result.name = fields.name.trim();
    }
    if (fields.phone !== undefined) {
      if (typeof fields.phone !== "string" || !isValidPhone(fields.phone)) {
        throw new BusinessRuleError("invalid phone");
      }
      const phone = normalizePhone(fields.phone);
      if (await this.deps.accounts.isPhoneTaken(phone, userId)) {
        throw new ConflictError("phone already exists");
      }
      result.phone = phone;
    }
    return result;
  }
}
