import type {
  AdminAuthSession,
  SessionReader,
  UserSession,
} from "../../application/ports/auth-session.port";
import type { AdminAuth } from "./admin-auth";
import type { UserAuth } from "./user-auth";

export class UserSessionReader implements SessionReader<UserSession> {
  constructor(private readonly auth: UserAuth) {}

  async read(headers: Headers): Promise<UserSession | null> {
    const result = await this.auth.api.getSession({ headers });
    if (!result) return null;
    return {
      sessionId: result.session.id,
      userId: result.user.id,
      name: result.user.name,
      email: result.user.email,
      phone: result.user.phone,
    };
  }
}

export class AdminSessionReader implements SessionReader<AdminAuthSession> {
  constructor(private readonly auth: AdminAuth) {}

  async read(headers: Headers): Promise<AdminAuthSession | null> {
    const result = await this.auth.api.getSession({ headers });
    if (!result) return null;
    return { sessionId: result.session.id, authUserId: result.user.id };
  }
}
