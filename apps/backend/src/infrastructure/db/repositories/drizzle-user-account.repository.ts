import { and, eq, ne } from "drizzle-orm";
import type { UserAccountRepository } from "../../../domain/account/user-account.repository";
import type { DbExecutor } from "../executor";
import { auth_users } from "../schema";

/** Membaca auth_users (milik better-auth); tidak pernah menulis. */
export class DrizzleUserAccountRepository implements UserAccountRepository {
  constructor(private readonly db: DbExecutor) {}

  async isPhoneTaken(phone: string, exceptUserId?: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: auth_users.id })
      .from(auth_users)
      .where(
        and(
          eq(auth_users.phone, phone),
          exceptUserId ? ne(auth_users.id, exceptUserId) : undefined,
        ),
      )
      .limit(1);
    return row !== undefined;
  }
}
