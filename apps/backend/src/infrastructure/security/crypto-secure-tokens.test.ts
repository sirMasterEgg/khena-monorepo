import { describe, expect, it } from "bun:test";
import { CryptoSecureTokens } from "./crypto-secure-tokens";

describe("CryptoSecureTokens", () => {
  const tokens = new CryptoSecureTokens();

  it("menghasilkan token base64url 32 byte yang berbeda setiap kali", () => {
    const a = tokens.generate();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokens.generate()).not.toBe(a);
  });

  it("hash = sha256 hex yang stabil dan bukan token itu sendiri", () => {
    const token = tokens.generate();
    expect(tokens.hash(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(tokens.hash(token)).toBe(tokens.hash(token));
    expect(tokens.hash(token)).not.toBe(token);
    expect(tokens.hash("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("equals membandingkan nilai, termasuk panjang berbeda", () => {
    expect(tokens.equals("abc", "abc")).toBe(true);
    expect(tokens.equals("abc", "abd")).toBe(false);
    expect(tokens.equals("abc", "abcd")).toBe(false);
  });
});
