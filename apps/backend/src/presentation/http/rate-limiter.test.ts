import { describe, expect, it } from "bun:test";
import { clientIp, FixedWindowRateLimiter } from "./rate-limiter";

describe("FixedWindowRateLimiter", () => {
  it("menolak request yang melewati limit dalam satu window", () => {
    let now = 0;
    const limiter = new FixedWindowRateLimiter({ limit: 2, windowMs: 1000, now: () => now });
    expect(limiter.consume("ip")).toBe(true);
    expect(limiter.consume("ip")).toBe(true);
    expect(limiter.consume("ip")).toBe(false);
    now = 500;
    expect(limiter.consume("ip")).toBe(false);
  });

  it("mereset hitungan di window baru", () => {
    let now = 0;
    const limiter = new FixedWindowRateLimiter({ limit: 1, windowMs: 1000, now: () => now });
    expect(limiter.consume("ip")).toBe(true);
    expect(limiter.consume("ip")).toBe(false);
    now = 1000;
    expect(limiter.consume("ip")).toBe(true);
  });

  it("menghitung tiap key secara terpisah", () => {
    const limiter = new FixedWindowRateLimiter({ limit: 1, windowMs: 1000, now: () => 0 });
    expect(limiter.consume("a")).toBe(true);
    expect(limiter.consume("b")).toBe(true);
  });
});

describe("clientIp", () => {
  const server = { requestIP: () => ({ address: "10.0.0.1" }) };

  it("memakai IP pertama X-Forwarded-For kalau trustProxy", () => {
    const request = new Request("http://x/", {
      headers: { "x-forwarded-for": "1.1.1.1, 2.2.2.2" },
    });
    expect(clientIp(request, server, true)).toBe("1.1.1.1");
  });

  it("mengabaikan X-Forwarded-For kalau tidak trustProxy", () => {
    const request = new Request("http://x/", { headers: { "x-forwarded-for": "1.1.1.1" } });
    expect(clientIp(request, server, false)).toBe("10.0.0.1");
  });

  it("memakai unknown kalau IP tidak diketahui", () => {
    expect(clientIp(new Request("http://x/"), null, false)).toBe("unknown");
  });
});
