import { describe, expect, it } from "bun:test";
import { buildPaginationMeta, isErrorEnvelope } from "./envelope";

describe("buildPaginationMeta", () => {
  it("mengembalikan totalPages 0 kalau tidak ada data", () => {
    expect(buildPaginationMeta(1, 20, 0)).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
  });

  it("membulatkan totalPages ke atas", () => {
    expect(buildPaginationMeta(2, 20, 41).totalPages).toBe(3);
  });
});

describe("isErrorEnvelope", () => {
  it("menerima envelope error yang valid", () => {
    expect(isErrorEnvelope({ error: { code: "NOT_FOUND", message: "x", details: null } })).toBe(
      true,
    );
  });

  it("menolak envelope sukses", () => {
    expect(isErrorEnvelope({ data: 1 })).toBe(false);
  });

  it("menolak nilai yang bukan objek", () => {
    expect(isErrorEnvelope(null)).toBe(false);
    expect(isErrorEnvelope("error")).toBe(false);
  });
});
