import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { multistream, pino, type StreamEntry } from "pino";
import pretty from "pino-pretty";
import pinoRoll from "pino-roll";
import type { AppLogger, LogFields } from "../../application/ports/logger.port";
import type { AppConfig } from "../config/env";

/**
 * Lapis kedua pengaman data sensitif (00 §7.3). Lapis pertama: jangan pernah
 * memasukkan data ini ke log sama sekali.
 */
const REDACT_PATHS = [
  "password",
  "*.password",
  "token",
  "*.token",
  "csrfToken",
  "*.csrfToken",
  "sessionId",
  "*.sessionId",
  "cookie",
  "*.cookie",
  "authorization",
  "*.authorization",
  "headers.cookie",
  "headers.authorization",
];

/**
 * Logger pino yang menulis ke DUA tujuan:
 * 1. File JSON harian di config.log.dir (pino-roll, simpan 30 file).
 * 2. Stdout: pino-pretty di development, JSON di production.
 * Memakai multistream (in-process), BUKAN pino.transport (worker thread),
 * supaya perilakunya sama di Bun.
 */
export async function createPinoLogger(config: AppConfig): Promise<AppLogger> {
  if (config.log.level === "silent") {
    return new PinoAppLogger(pino({ level: "silent" }));
  }

  mkdirSync(config.log.dir, { recursive: true });
  const fileStream = await pinoRoll({
    file: join(config.log.dir, "app"),
    frequency: "daily",
    dateFormat: "yyyy-MM-dd",
    extension: ".log",
    mkdir: true,
    limit: { count: 30 },
  });

  const streams: StreamEntry[] = [
    { level: config.log.level, stream: fileStream },
    {
      level: config.log.level,
      stream:
        config.nodeEnv === "development"
          ? pretty({ colorize: true, translateTime: "SYS:standard", ignore: "pid,hostname" })
          : process.stdout,
    },
  ];

  const logger = pino(
    {
      level: config.log.level,
      base: { service: "backend", env: config.nodeEnv },
      redact: { paths: REDACT_PATHS, censor: "[REDACTED]" },
      timestamp: pino.stdTimeFunctions.isoTime,
    },
    multistream(streams),
  );
  return new PinoAppLogger(logger);
}

class PinoAppLogger implements AppLogger {
  constructor(private readonly logger: pino.Logger) {}
  debug(fields: LogFields, message: string) {
    this.logger.debug(fields, message);
  }
  info(fields: LogFields, message: string) {
    this.logger.info(fields, message);
  }
  warn(fields: LogFields, message: string) {
    this.logger.warn(fields, message);
  }
  error(fields: LogFields, message: string) {
    this.logger.error(fields, message);
  }
}
