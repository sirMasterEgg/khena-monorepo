import type { AppLogger, LogFields } from "../../src/application/ports/logger.port";

export interface LoggedEntry {
  level: "debug" | "info" | "warn" | "error";
  fields: LogFields;
  message: string;
}

export class InMemoryLogger implements AppLogger {
  readonly logged: LoggedEntry[] = [];

  debug(fields: LogFields, message: string) {
    this.logged.push({ level: "debug", fields, message });
  }
  info(fields: LogFields, message: string) {
    this.logged.push({ level: "info", fields, message });
  }
  warn(fields: LogFields, message: string) {
    this.logged.push({ level: "warn", fields, message });
  }
  error(fields: LogFields, message: string) {
    this.logged.push({ level: "error", fields, message });
  }

  /** Entri dengan `fields.type` tertentu ("request", "action", "client", ...). */
  entries(type: string): LoggedEntry[] {
    return this.logged.filter((entry) => entry.fields.type === type);
  }
}
