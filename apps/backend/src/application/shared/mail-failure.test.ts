import { describe, expect, it } from "bun:test";
import { mailFailureFields } from "./mail-failure";

describe("mailFailureFields", () => {
  it("membaca provider dan status tanpa pesan error", () => {
    const error = Object.assign(new Error("rahasia"), { provider: "resend", status: 500 });
    expect(mailFailureFields(error)).toEqual({
      errorName: "Error",
      provider: "resend",
      status: 500,
    });
  });

  it("Error biasa hanya punya nama", () => {
    expect(mailFailureFields(new TypeError("rahasia"))).toEqual({ errorName: "TypeError" });
  });

  it("mengabaikan nilai non-objek dan field bertipe salah", () => {
    for (const value of ["rahasia", null, undefined, 42]) {
      expect(mailFailureFields(value)).toEqual({ errorName: "unknown" });
    }
    expect(mailFailureFields({ provider: 1, status: "500" })).toEqual({ errorName: "unknown" });
  });
});
