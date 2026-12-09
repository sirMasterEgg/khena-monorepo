import type { AppLogger } from "./application/ports/logger.port";
import type { AppConfig } from "./infrastructure/config/env";
import { createDb } from "./infrastructure/db/client";
import { createPinoLogger } from "./infrastructure/logging/pino-logger";

export type { AppConfig } from "./infrastructure/config/env";

/**
 * COMPOSITION ROOT (00 §3). Satu-satunya tempat adapter infrastructure dibuat
 * dan dirangkai ke use case. Presentation hanya melihat tipe Container.
 */
export interface Container {
  config: AppConfig;
  logger: AppLogger;
  /** Dipanggil main.ts sebelum listen (instruksi 04: sinkron permission). */
  startup(): Promise<void>;
  /** Tutup koneksi DB saat shutdown. */
  shutdown(): Promise<void>;
}

export async function createContainer(config: AppConfig): Promise<Container> {
  const logger = await createPinoLogger(config);
  const { pool } = createDb(config.databaseUrl);

  return {
    config,
    logger,
    async startup() {},
    async shutdown() {
      await pool.end();
    },
  };
}
