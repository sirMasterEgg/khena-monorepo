import { describe, expect, it } from "bun:test";
import { type Actor, actorToAuditString, actorToString } from "./actor";

describe("actorToString", () => {
  const cases: [Actor, string][] = [
    [{ kind: "admin", id: "0193-abc" }, "admin:0193-abc"],
    [{ kind: "user", id: "0193-def" }, "user:0193-def"],
    [{ kind: "guest", email: "budi@example.com" }, "guest:budi@example.com"],
    [{ kind: "system" }, "system"],
    [{ kind: "webhook", provider: "midtrans" }, "midtrans"],
    [{ kind: "anonymous" }, "anonymous"],
  ];

  for (const [actor, expected] of cases) {
    it(`memformat actor ${actor.kind} menjadi ${expected}`, () => {
      expect(actorToString(actor)).toBe(expected);
    });
  }

  it("mengubah email guest menjadi huruf kecil", () => {
    expect(actorToString({ kind: "guest", email: "Budi@Example.COM" })).toBe(
      "guest:budi@example.com",
    );
  });
});

describe("actorToAuditString", () => {
  it("melempar error untuk actor anonymous", () => {
    expect(() => actorToAuditString({ kind: "anonymous" })).toThrow(
      "anonymous actor cannot write data",
    );
  });

  it("mengembalikan string actor untuk actor lain", () => {
    expect(actorToAuditString({ kind: "system" })).toBe("system");
    expect(actorToAuditString({ kind: "admin", id: "1" })).toBe("admin:1");
  });
});
