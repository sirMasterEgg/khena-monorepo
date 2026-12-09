import type { ClientLogContext, ClientLogLevel } from "@khena/shared";

/** Mengirim log aksi ke backend (POST /api/logs). Lihat docs/instruksi/00 §7.4. */
export interface ActionLogger {
  log(event: string, context?: ClientLogContext, level?: ClientLogLevel): void;
}
