import { describe, expect, it } from "bun:test";
import {
  addDays,
  daysBetween,
  jakartaDay,
  jakartaNoon,
  jakartaStartOfDay,
  mondayOf,
} from "./calendar";

describe("jakartaNoon", () => {
  it("tengah hari Jakarta: tanggal UTC sama dengan tanggal Jakarta", () => {
    const noon = jakartaNoon("2026-12-01");
    expect(noon.toISOString()).toBe("2026-12-01T05:00:00.000Z");
    expect(jakartaDay(noon)).toBe("2026-12-01");
  });
});

describe("kalender Asia/Jakarta", () => {
  it("jakartaDay menggeser UTC+7 (lewat tengah malam Jakarta = hari berikutnya)", () => {
    expect(jakartaDay(new Date("2026-12-09T16:59:59Z"))).toBe("2026-12-09");
    expect(jakartaDay(new Date("2026-12-09T17:00:00Z"))).toBe("2026-12-10");
  });

  it("jakartaStartOfDay mengembalikan instan 00:00 Jakarta", () => {
    expect(jakartaStartOfDay("2026-12-10").toISOString()).toBe("2026-12-09T17:00:00.000Z");
  });

  it("addDays dan daysBetween lintas bulan dan tahun", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-12-01", "2026-12-10")).toBe(9);
    expect(daysBetween("2026-12-10", "2026-12-01")).toBe(-9);
  });

  it("mondayOf: Senin tetap, Minggu mundur 6 hari", () => {
    expect(mondayOf("2026-12-07")).toBe("2026-12-07"); // Senin
    expect(mondayOf("2026-12-10")).toBe("2026-12-07"); // Kamis
    expect(mondayOf("2026-12-13")).toBe("2026-12-07"); // Minggu
    expect(mondayOf("2026-12-14")).toBe("2026-12-14");
  });
});
