// Hanya untuk `bunx auth@latest generate` (CLI butuh default export). Bukan bagian aplikasi.
import { UserAccountPolicy } from "../../src/application/account/user-account.policy";
import { createUserAuth } from "../../src/infrastructure/auth/user-auth";
import { loadConfig } from "../../src/infrastructure/config/env";
import { createDb } from "../../src/infrastructure/db/client";

const config = loadConfig();
export default createUserAuth({
  db: createDb(config.databaseUrl).db,
  config,
  // Policy tidak dipakai saat generate schema; isinya cukup stub.
  policy: new UserAccountPolicy({
    accounts: { findByIds: async () => [], isPhoneTaken: async () => false },
  }),
  // Mailer juga stub: tidak ada email yang dikirim saat generate schema.
  mailer: { send: async () => {} },
  captcha: { verify: async () => {} },
  logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
});
