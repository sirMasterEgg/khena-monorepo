/** Rate limiter fixed-window di memori (cukup untuk satu instance server). */
export class FixedWindowRateLimiter {
  private readonly hits = new Map<string, { windowStart: number; count: number }>();

  constructor(private readonly options: { limit: number; windowMs: number; now?: () => number }) {}

  /** true kalau request boleh lanjut. */
  consume(key: string): boolean {
    const now = this.options.now?.() ?? Date.now();
    const current = this.hits.get(key);
    if (!current || now - current.windowStart >= this.options.windowMs) {
      this.hits.set(key, { windowStart: now, count: 1 });
      this.prune(now);
      return true;
    }
    current.count += 1;
    return current.count <= this.options.limit;
  }

  // Cegah Map tumbuh tanpa batas: buang window yang sudah lewat.
  private prune(now: number) {
    if (this.hits.size < 10_000) return;
    for (const [key, value] of this.hits) {
      if (now - value.windowStart >= this.options.windowMs) this.hits.delete(key);
    }
  }
}

/** IP klien. Di belakang proxy dipercaya dari X-Forwarded-For (IP pertama), selain itu dari socket. */
export function clientIp(
  request: Request,
  server: { requestIP(request: Request): { address: string } | null } | null | undefined,
  trustProxy: boolean,
): string {
  if (trustProxy) {
    const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (forwarded) return forwarded;
  }
  return server?.requestIP(request)?.address ?? "unknown";
}
