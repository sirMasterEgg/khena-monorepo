import type { AdministratorRepository } from "../../domain/access/administrator.repository";
import type { PermissionRepository } from "../../domain/access/permission.repository";
import type { AdminAuthSession, SessionReader } from "../ports/auth-session.port";
import type { CurrentAdmin } from "./current-admin";

/**
 * Siapa admin yang sedang login: sesi better-auth admin yang valid DAN administrator
 * aktif yang tertaut ke akun login itu. Satu-satunya tempat aturan "siapa yang dianggap
 * login sebagai admin". BUKAN use case: dipanggil di setiap request admin, mencatatnya
 * sebagai action akan membanjiri log.
 */
export class AdminSessionResolver {
  constructor(
    private readonly deps: {
      sessions: SessionReader<AdminAuthSession>;
      administrators: AdministratorRepository;
      permissions: PermissionRepository;
    },
  ) {}

  async resolve(headers: Headers): Promise<CurrentAdmin | null> {
    const session = await this.deps.sessions.read(headers);
    if (!session) return null;
    const administrator = await this.deps.administrators.findActiveByAuthUserId(session.authUserId);
    if (!administrator) return null;
    const permissions = await this.deps.permissions.codesByRoleId(administrator.role.id);
    return { sessionId: session.sessionId, administrator, permissions };
  }
}
