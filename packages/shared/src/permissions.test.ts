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

describe("permission modul katalog lanjutan", () => {
  it("memuat kode baru", () => {
    for (const code of [
      "room_type.create",
      "finish.delete",
      "collection.update",
      "media.read",
      "care_instruction.read",
      // K49 (instruksi 25): care instruction sekarang dikelola admin.
      "care_instruction.create",
      "care_instruction.update",
      "care_instruction.delete",
    ]) {
      expect(isPermissionCode(code)).toBe(true);
    }
    expect(isPermissionCode("care_instruction.publish")).toBe(false);
  });
});
