export type LogFields = Record<string, unknown>;

/** Logger aplikasi. Implementasi: pino (infrastructure/logging/pino-logger.ts). */
export interface AppLogger {
  debug(fields: LogFields, message: string): void;
  info(fields: LogFields, message: string): void;
  warn(fields: LogFields, message: string): void;
  error(fields: LogFields, message: string): void;
}
