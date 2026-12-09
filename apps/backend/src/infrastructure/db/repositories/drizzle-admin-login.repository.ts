import { and, eq } from "drizzle-orm";
import type { AdminLoginRepository } from "../../../domain/access/admin-login.repository";
import type { DbExecutor } from "../executor";
import { admin_auth_accounts, admin_auth_sessions, admin_auth_users } from "../schema";

// HARUS sama dengan nilai yang ditulis better-auth untuk akun email + password. Kalau
// berbeda, sign-in selalu gagal "Invalid email or password".
// Catatan: better-auth 1.7.0-1.7.2 juga menulis kolom `issuer` ("local:credential"); di versi
// terpasang (1.7.30) kolom itu sudah tidak ada (migrasi 0001).
const CREDENTIAL_PROVIDER_ID = "credential";

export class DrizzleAdminLoginRepository implements AdminLoginRepository {
  constructor(private readonly db: DbExecutor) {}

  async createLogin(input: { name: string; email: string; passwordHash: string }): Promise<string> {
    const userId = Bun.randomUUIDv7();
    const now = new Date();
    await this.db.insert(admin_auth_users).values({
      id: userId,
      name: input.name,
      email: input.email,
      // Admin dibuat oleh admin lain, tidak ada alur verifikasi email.
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    });
    await this.db.insert(admin_auth_accounts).values({
      id: Bun.randomUUIDv7(),
      userId,
      providerId: CREDENTIAL_PROVIDER_ID,
      accountId: userId,
      password: input.passwordHash,
      createdAt: now,
      updatedAt: now,
    });
    return userId;
  }

  async updateProfile(userId: string, patch: { name?: string; email?: string }): Promise<void> {
    const set: { name?: string; email?: string } = {};
    if (patch.name !== undefined) set.name = patch.name;
    if (patch.email !== undefined) set.email = patch.email;
    if (Object.keys(set).length === 0) return;
    await this.db.update(admin_auth_users).set(set).where(eq(admin_auth_users.id, userId));
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    await this.db
      .update(admin_auth_accounts)
      .set({ password: passwordHash })
      .where(
        and(
          eq(admin_auth_accounts.userId, userId),
          eq(admin_auth_accounts.providerId, CREDENTIAL_PROVIDER_ID),
        ),
      );
  }

  async deleteSessions(userId: string): Promise<void> {
    await this.db.delete(admin_auth_sessions).where(eq(admin_auth_sessions.userId, userId));
  }

  async deleteLogin(userId: string): Promise<void> {
    await this.db.delete(admin_auth_users).where(eq(admin_auth_users.id, userId));
  }
}
