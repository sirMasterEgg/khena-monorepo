import { describe, expect, it } from "bun:test";
import { nextReadAt, nextStarredAt, normalizeEmail } from "./inquiry";

const earlier = new Date("2026-12-01T00:00:00Z");
const now = new Date("2026-12-10T00:00:00Z");

describe("aturan pesan kontak", () => {
  it("read_at hanya diisi sekali", () => {
    expect(nextReadAt(null, now)).toBe(now);
    expect(nextReadAt(earlier, now)).toBe(earlier);
  });

  it("starred_at adalah toggle", () => {
    expect(nextStarredAt(null, now)).toBe(now);
    expect(nextStarredAt(earlier, now)).toBeNull();
  });

  it("email dinormalisasi lowercase tanpa spasi tepi", () => {
    expect(normalizeEmail("  Sari@Example.COM ")).toBe("sari@example.com");
  });
});
