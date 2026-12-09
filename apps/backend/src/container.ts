import { RecordClientLogsUseCase } from "./application/logging/record-client-logs.use-case";
import type { AppLogger } from "./application/ports/logger.port";
import { CheckHealthUseCase } from "./application/system/check-health.use-case";
import type { AppConfig } from "./infrastructure/config/env";
import { createDb } from "./infrastructure/db/client";
import { DrizzleHealth } from "./infrastructure/db/drizzle-health";
import { createPinoLogger } from "./infrastructure/logging/pino-logger";

export type { AppConfig } from "./infrastructure/config/env";

/**
 * COMPOSITION ROOT (00 §3). Satu-satunya tempat adapter infrastructure dibuat
 * dan dirangkai ke use case. Presentation hanya melihat tipe Container.
 */
export interface Container {
  config: AppConfig;
  logger: AppLogger;
  useCases: {
    system: { checkHealth: CheckHealthUseCase };
    logging: { recordClientLogs: RecordClientLogsUseCase };
  };
  /** Dipanggil main.ts sebelum listen (instruksi 04: sinkron permission). */
  startup(): Promise<void>;
  /** Tutup koneksi DB saat shutdown. */
  shutdown(): Promise<void>;
}

export async function createContainer(config: AppConfig): Promise<Container> {
  const logger = await createPinoLogger(config);
  const { db, pool } = createDb(config.databaseUrl);

  return {
    config,
    logger,
    useCases: {
      system: { checkHealth: new CheckHealthUseCase({ database: new DrizzleHealth(db) }) },
      logging: { recordClientLogs: new RecordClientLogsUseCase({ logger }) },
    },
    async startup() {},
    async shutdown() {
      await pool.end();
    },
  };
}
