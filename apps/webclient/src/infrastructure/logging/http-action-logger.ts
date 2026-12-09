import {
  CLIENT_LOG_LIMITS,
  type ClientLogContext,
  type ClientLogEntry,
  type ClientLogLevel,
  LOG_EVENT_PATTERN,
} from "@khena/shared";
import type { ActionLogger } from "../../application/ports/action-logger.port";
import { env } from "../config/env";

const MAX_QUEUE = 200;
const FLUSH_INTERVAL_MS = 5000;
const FLUSH_THRESHOLD = 20;

/**
 * Mengirim log aksi ke backend secara batch (`source: "webclient"`). Memakai fetch `keepalive` supaya
 * terkirim saat halaman ditutup. Aman dibuat saat server-render: timer dan listener hanya dipasang di browser.
 * Gagal kirim: entri dibuang. Token pelacakan, telepon, dan alamat TIDAK PERNAH dimasukkan ke log.
 */
export class HttpActionLogger implements ActionLogger {
  private queue: ClientLogEntry[] = [];

  constructor() {
    if (typeof window === "undefined") return;
    window.setInterval(() => this.flush(), FLUSH_INTERVAL_MS);
    window.addEventListener("pagehide", () => this.flush());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") this.flush();
    });
  }

  log(event: string, context?: ClientLogContext, level: ClientLogLevel = "info"): void {
    if (typeof window === "undefined" || !LOG_EVENT_PATTERN.test(event)) return;
    this.queue.push({
      level,
      event,
      path: window.location.pathname.slice(0, CLIENT_LOG_LIMITS.maxPathLength),
      timestamp: new Date().toISOString(),
      ...(context ? { context } : {}),
    });
    if (this.queue.length > MAX_QUEUE) this.queue = this.queue.slice(-MAX_QUEUE);
    if (this.queue.length >= FLUSH_THRESHOLD) this.flush();
  }

  private flush(): void {
    while (this.queue.length > 0) {
      const entries = this.queue.splice(0, CLIENT_LOG_LIMITS.maxEntriesPerBatch);
      void fetch(`${env.apiBaseUrl}/api/logs`, {
        method: "POST",
        credentials: "include",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "webclient", entries }),
      }).catch(() => {
        // dibuang: log tidak boleh mengganggu aplikasi
      });
    }
  }
}
