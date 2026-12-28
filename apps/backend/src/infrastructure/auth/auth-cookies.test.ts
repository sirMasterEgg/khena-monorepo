import { describe, expect, it } from "bun:test";
import { createTestContainer } from "../../../tests/helpers/test-container";
import type { AppConfig } from "../config/env";
import type { Db } from "../db/client";
import { createAdminAuth } from "./admin-auth";
import { createUserAuth } from "./user-auth";

/**
 * Atribut cookie sesi dibaca dari konteks better-auth, tanpa database: handler di test HTTP palsu,
 * jadi cookie sesi tidak bisa diperiksa lewat `app.handle`.
 */
async function sessionCookies(overrides: Partial<AppConfig["auth"]>) {
  const container = createTestContainer();
  const config = { ...container.config, auth: { ...container.config.auth, ...overrides } };
  // Adapter Drizzle baru menyentuh database saat ada request.
  const deps = { db: {} as Db, config, logger: container.logger };
  const user = createUserAuth({
    ...deps,
    policy: {} as Parameters<typeof createUserAuth>[0]["policy"],
    captcha: container.captcha,
    mailer: {} as Parameters<typeof createUserAuth>[0]["mailer"],
  });
  const admin = createAdminAuth({
    ...deps,
    captcha: container.captcha,
    hasher: {} as Parameters<typeof createAdminAuth>[0]["hasher"],
  });
  return [
    (await user.$context).authCookies.sessionToken.attributes,
    (await admin.$context).authCookies.sessionToken.attributes,
  ];
}

describe("atribut cookie sesi better-auth", () => {
  it("default: SameSite=lax untuk user dan admin", async () => {
    for (const attributes of await sessionCookies({})) {
      expect(attributes.sameSite).toBe("lax");
    }
  });

  it("COOKIE_SAME_SITE=none: SameSite=none dan Secure untuk user dan admin", async () => {
    for (const attributes of await sessionCookies({ cookieSecure: true, cookieSameSite: "none" })) {
      expect(attributes.sameSite).toBe("none");
      expect(attributes.secure).toBe(true);
    }
  });
});
