import { RecordClientLogsUseCase } from "../../src/application/logging/record-client-logs.use-case";
import type { DatabaseHealth } from "../../src/application/ports/health.port";
import { CheckHealthUseCase } from "../../src/application/system/check-health.use-case";
import type { AppConfig, Container } from "../../src/container";
import { InMemoryLogger } from "../fakes/in-memory-logger";

export const TEST_CONFIG: AppConfig = {
  nodeEnv: "test",
  port: 5100,
  databaseUrl: "postgres://test:test@localhost:5433/khena_test",
  log: { level: "silent", dir: "./logs" },
  appPublicUrl: "http://localhost:3100",
  adminAppUrl: "http://localhost:5174",
  trustProxy: false,
  auth: {
    baseUrl: "http://localhost:5100",
    userSecret: "test-user-secret-dummy-0123456789abcdef",
    adminSecret: "test-admin-secret-dummy-0123456789abcdef",
    csrfSecret: "test-csrf-secret-dummy-0123456789abcdef",
    cookieSecure: false,
  },
};

export interface TestContainerOverrides {
  config?: Partial<AppConfig>;
  database?: DatabaseHealth;
}

/**
 * Container lengkap berisi fake. Setiap instruksi yang menambah use case wajib
 * menambahkannya di sini juga.
 */
export function createTestContainer(
  overrides: TestContainerOverrides = {},
): Container & { logger: InMemoryLogger } {
  const logger = new InMemoryLogger();
  const database = overrides.database ?? { ping: async () => true };
  return {
    config: { ...TEST_CONFIG, ...overrides.config },
    logger,
    useCases: {
      system: { checkHealth: new CheckHealthUseCase({ database }) },
      logging: { recordClientLogs: new RecordClientLogsUseCase({ logger }) },
    },
    async startup() {},
    async shutdown() {},
  };
}
