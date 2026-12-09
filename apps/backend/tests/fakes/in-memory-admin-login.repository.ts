import type { AdminLoginRepository } from "../../src/domain/access/admin-login.repository";
import type { InMemoryAccessStore } from "./in-memory-access-store";

export class InMemoryAdminLoginRepository implements AdminLoginRepository {
  constructor(private readonly store: InMemoryAccessStore) {}

  private login(userId: string) {
    return this.store.logins.find((l) => l.id === userId);
  }

  async createLogin(input: { name: string; email: string; passwordHash: string }) {
    const id = this.store.nextId("login");
    this.store.logins.push({ id, ...input, sessions: 0 });
    return id;
  }

  async updateProfile(userId: string, patch: { name?: string; email?: string }) {
    const login = this.login(userId);
    if (!login) return;
    if (patch.name !== undefined) login.name = patch.name;
    if (patch.email !== undefined) login.email = patch.email;
  }

  async updatePassword(userId: string, passwordHash: string) {
    const login = this.login(userId);
    if (login) login.passwordHash = passwordHash;
  }

  async deleteSessions(userId: string) {
    const login = this.login(userId);
    if (login) login.sessions = 0;
  }

  async deleteLogin(userId: string) {
    const index = this.store.logins.findIndex((l) => l.id === userId);
    if (index >= 0) this.store.logins.splice(index, 1);
    // Meniru FK `ON DELETE SET NULL`.
    for (const admin of this.store.administrators) {
      if (admin.authUserId === userId) admin.authUserId = null;
    }
  }
}
