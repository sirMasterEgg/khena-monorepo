import type { AppLogger } from "../../application/ports/logger.port";
import type { StorefrontCache } from "../../application/ports/storefront-cache.port";

const DEFAULT_TIMEOUT_MS = 5_000;

export interface HttpStorefrontCacheOptions {
  /** URL lengkap endpoint revalidasi webclient. */
  url: string;
  secret: string;
  logger: AppLogger;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

export class HttpStorefrontCache implements StorefrontCache {
  private readonly pending = new Set<string>();

  constructor(private readonly options: HttpStorefrontCacheOptions) {}

  invalidate(tags: string[]): void {
    if (tags.length === 0) return;
    const alreadyScheduled = this.pending.size > 0;
    for (const tag of tags) this.pending.add(tag);
    // Tag digabung per tick: aksi yang menyentuh banyak data tetap menghasilkan satu request.
    if (!alreadyScheduled) queueMicrotask(() => void this.flush());
  }

  private async flush(): Promise<void> {
    const tags = [...this.pending];
    this.pending.clear();
    const { url, secret, fetchFn = fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = this.options;
    try {
      const response = await fetchFn(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Revalidate-Secret": secret },
        body: JSON.stringify({ tags }),
        // Redirect tidak diikuti supaya header secret tidak terkirim ke alamat lain.
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) this.warn(response.status);
    } catch {
      this.warn(null);
    }
  }

  private warn(status: number | null): void {
    this.options.logger.warn(
      { type: "system", event: "storefront.revalidate_failed", status },
      "storefront revalidation failed",
    );
  }
}
