import { describe, expect, it } from "bun:test";
import { HmacCsrfTokens } from "./hmac-csrf-tokens";

const SECRET = "s".repeat(32);

describe("HmacCsrfTokens", () => {
  const tokens = new HmacCsrfTokens(SECRET);

  it("menerima token yang diterbitkan untuk sesi yang sama", () => {
    expect(tokens.verify(tokens.issue("session-1"), "session-1")).toBe(true);
  });

  it("menghasilkan token berbeda setiap kali diterbitkan", () => {
    expect(tokens.issue("session-1")).not.toBe(tokens.issue("session-1"));
  });

  it("menolak token milik sesi lain", () => {
    expect(tokens.verify(tokens.issue("session-1"), "session-2")).toBe(false);
  });

  it("menolak token yang ditandatangani secret lain", () => {
    const other = new HmacCsrfTokens("x".repeat(32));
    expect(tokens.verify(other.issue("session-1"), "session-1")).toBe(false);
  });

  it("menolak token yang rusak", () => {
    const token = tokens.issue("session-1");
    const [signature = "", random = ""] = token.split(".");
    expect(tokens.verify("", "session-1")).toBe(false);
    expect(tokens.verify("tanpa-titik", "session-1")).toBe(false);
    expect(tokens.verify(`${signature}.`, "session-1")).toBe(false);
    expect(tokens.verify(`${signature}.${random}x`, "session-1")).toBe(false);
    expect(tokens.verify(`zzzz.${random}`, "session-1")).toBe(false);
    expect(tokens.verify(`${"0".repeat(signature.length)}.${random}`, "session-1")).toBe(false);
  });
});
