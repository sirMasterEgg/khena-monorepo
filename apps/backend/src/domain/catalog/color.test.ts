import { describe, expect, it } from "bun:test";
import { BusinessRuleError } from "../shared/errors";
import { normalizeHexCode } from "./color";

describe("normalizeHexCode", () => {
  it("mengubah ke huruf besar dan memangkas spasi", () => {
    expect(normalizeHexCode("#a1b2c3")).toBe("#A1B2C3");
    expect(normalizeHexCode(" #c8a165 ")).toBe("#C8A165");
  });

  it("menolak format yang salah", () => {
    for (const bad of ["A1B2C3", "#abc", "#12345G", "#1234567", "", "red"]) {
      expect(() => normalizeHexCode(bad)).toThrow(BusinessRuleError);
    }
    expect(() => normalizeHexCode("#xyz")).toThrow("invalid hex code");
  });
});
