import { describe, expect, it } from "bun:test";
import { normalizeAdminEmail } from "./administrator";

describe("normalizeAdminEmail", () => {
  it("memangkas spasi dan mengubah ke huruf kecil", () => {
    expect(normalizeAdminEmail("  ADMIN@Khena.Local ")).toBe("admin@khena.local");
  });
});
