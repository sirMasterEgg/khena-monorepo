// Hanya untuk `bunx auth@latest generate` (CLI butuh default export). Bukan bagian aplikasi.
import { createAdminAuth } from "../../src/infrastructure/auth/admin-auth";
import { BunPasswordHasher } from "../../src/infrastructure/auth/bun-password-hasher";
import { loadConfig } from "../../src/infrastructure/config/env";
import { createDb } from "../../src/infrastructure/db/client";

const config = loadConfig();
export default createAdminAuth({
  db: createDb(config.databaseUrl).db,
  config,
  hasher: new BunPasswordHasher(),
  captcha: { verify: async () => {} },
});
