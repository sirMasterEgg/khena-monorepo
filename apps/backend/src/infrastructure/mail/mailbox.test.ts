import { describe, expect, it } from "bun:test";
import { parseMailbox } from "./mailbox";

describe("parseMailbox", () => {
  it("memisahkan nama dan alamat", () => {
    expect(parseMailbox("Khena <no-reply@khena.co.id>")).toEqual({
      name: "Khena",
      email: "no-reply@khena.co.id",
    });
    expect(parseMailbox('"Khena Furniture" <no-reply@khena.co.id>')).toEqual({
      name: "Khena Furniture",
      email: "no-reply@khena.co.id",
    });
  });

  it("menerima alamat tanpa nama", () => {
    expect(parseMailbox(" no-reply@khena.co.id ")).toEqual({ email: "no-reply@khena.co.id" });
    expect(parseMailbox("<no-reply@khena.co.id>")).toEqual({ email: "no-reply@khena.co.id" });
  });

  it("menolak format yang salah", () => {
    for (const value of ["", "Khena", "Khena <>", "Khena no-reply@khena.co.id", "a@b, c@d"]) {
      expect(() => parseMailbox(value)).toThrow("Invalid MAIL_FROM");
    }
  });
});
