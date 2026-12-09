import { describe, expect, it } from "bun:test";
import { BusinessRuleError } from "../shared/errors";
import { assertRoleEditable } from "./role";

describe("assertRoleEditable", () => {
  it("menolak role sistem", () => {
    expect(() => assertRoleEditable({ isSystem: true })).toThrow(BusinessRuleError);
    expect(() => assertRoleEditable({ isSystem: true })).toThrow("system role cannot be modified");
  });

  it("mengizinkan role biasa", () => {
    expect(() => assertRoleEditable({ isSystem: false })).not.toThrow();
  });
});
