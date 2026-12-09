/** Kontrak log dari frontend ke backend (POST /api/logs). Lihat docs/instruksi/00 §7. */

export const LOG_SOURCES = ["webclient", "webadmin"] as const;
export type LogSource = (typeof LOG_SOURCES)[number];

export const CLIENT_LOG_LEVELS = ["info", "warn", "error"] as const;
export type ClientLogLevel = (typeof CLIENT_LOG_LEVELS)[number];

export type ClientLogContext = Record<string, string | number | boolean | null>;

export interface ClientLogEntry {
  level: ClientLogLevel;
  /** Nama event, mis. "page.view", "catalog.product.create.success". */
  event: string;
  /** Path halaman saat event terjadi, TANPA query string. */
  path: string;
  /** Waktu di browser, ISO 8601. */
  timestamp: string;
  context?: ClientLogContext;
}

export interface ClientLogBatch {
  source: LogSource;
  entries: ClientLogEntry[];
}

export const CLIENT_LOG_LIMITS = {
  maxEntriesPerBatch: 50,
  maxContextKeys: 20,
  maxStringLength: 500,
  maxPathLength: 300,
  /** Request per menit per IP. */
  rateLimitPerMinute: 120,
} as const;

export const LOG_EVENT_PATTERN = /^[a-z0-9_]+(\.[a-z0-9_]+){1,4}$/;
