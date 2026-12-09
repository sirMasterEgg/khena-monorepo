import { describe, expect, it } from "bun:test";
import { ALL_PERMISSION_CODES, isPermissionCode } from "./permissions";

describe("permission registry", () => {
  it("memuat product.create", () => {
    expect(ALL_PERMISSION_CODES).toContain("product.create");
  });

  it("tidak memiliki kode duplikat", () => {
    expect(new Set(ALL_PERMISSION_CODES).size).toBe(ALL_PERMISSION_CODES.length);
  });

  it("isPermissionCode menolak kode yang tidak ada", () => {
    expect(isPermissionCode("product.fly")).toBe(false);
    expect(isPermissionCode("product.create")).toBe(true);
  });
});
