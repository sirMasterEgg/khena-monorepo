import { describe, expect, it } from "bun:test";
import { BusinessRuleError } from "../shared/errors";
import { addMonths, buildBucketPeriods, endOfMonth, MAX_BUCKETS, resolvePeriod } from "./period";

// 2026-12-09 adalah hari Rabu.
const TODAY = "2026-12-09";

describe("kalender bulan", () => {
  it("addMonths dan endOfMonth melewati batas tahun", () => {
    expect(addMonths("2026-11-17", 3)).toBe("2027-02-01");
    expect(addMonths("2026-01-31", -1)).toBe("2025-12-01");
    expect(endOfMonth("2026-12-09")).toBe("2026-12-31");
  });
});

describe("buildBucketPeriods", () => {
  it("day: setiap hari dalam rentang, termasuk ujung-ujungnya", () => {
    expect(buildBucketPeriods({ startDate: "2026-12-30", endDate: "2027-01-02" }, "day")).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });

  it("week: tanggal Senin, minggu parsial di awal tetap memakai Senin sebelumnya", () => {
    expect(buildBucketPeriods({ startDate: "2026-12-09", endDate: "2026-12-22" }, "week")).toEqual([
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
    ]);
  });

  it("month: tanggal 1 setiap bulan yang tersentuh rentang", () => {
    expect(buildBucketPeriods({ startDate: "2026-11-20", endDate: "2027-01-05" }, "month")).toEqual(
      ["2026-11-01", "2026-12-01", "2027-01-01"],
    );
  });

  it("satu hari saja menghasilkan satu bucket", () => {
    expect(buildBucketPeriods({ startDate: TODAY, endDate: TODAY }, "day")).toEqual([TODAY]);
  });
});

describe("resolvePeriod", () => {
  it("tanpa input memakai 30 hari berakhir hari ini per hari (bawaan backend lama)", () => {
    expect(resolvePeriod({}, TODAY)).toEqual({
      startDate: "2026-11-10",
      endDate: "2026-12-09",
      groupBy: "day",
    });
  });

  it("hanya endDate: start = end - 29 hari; hanya startDate: end = hari ini", () => {
    expect(resolvePeriod({ endDate: "2026-12-31" }, TODAY).startDate).toBe("2026-12-02");
    expect(resolvePeriod({ startDate: "2026-12-01" }, TODAY).endDate).toBe(TODAY);
  });

  it("groupBy eksplisit dipakai apa adanya", () => {
    expect(resolvePeriod({ groupBy: "week" }, TODAY).groupBy).toBe("week");
    expect(resolvePeriod({ groupBy: "month" }, TODAY).groupBy).toBe("month");
  });

  it("menolak tanggal tidak valid atau terbalik", () => {
    expect(() => resolvePeriod({ startDate: "2026-02-30", endDate: "2026-03-01" }, TODAY)).toThrow(
      "invalid date",
    );
    expect(() => resolvePeriod({ startDate: "2026-12-10", endDate: "2026-12-01" }, TODAY)).toThrow(
      "start date must be before or equal to end date",
    );
    expect(() => resolvePeriod({ startDate: "2026-12-20" }, TODAY)).toThrow(BusinessRuleError);
  });

  it("menolak rentang yang menghasilkan terlalu banyak bucket", () => {
    expect(() =>
      resolvePeriod({ startDate: "2020-01-01", endDate: "2026-12-31", groupBy: "day" }, TODAY),
    ).toThrow("date range is too large for the chosen grouping");
    // 400 hari per hari masih diizinkan, 401 tidak.
    const ok = resolvePeriod(
      { startDate: "2026-01-01", endDate: "2027-02-04", groupBy: "day" },
      TODAY,
    );
    expect(buildBucketPeriods(ok, ok.groupBy)).toHaveLength(MAX_BUCKETS);
    expect(() =>
      resolvePeriod({ startDate: "2026-01-01", endDate: "2027-02-05", groupBy: "day" }, TODAY),
    ).toThrow(BusinessRuleError);
    // Tahun penuh per bulan tentu aman.
    expect(
      buildBucketPeriods(
        resolvePeriod({ startDate: "2020-01-01", endDate: "2026-12-31", groupBy: "month" }, TODAY),
        "month",
      ),
    ).toHaveLength(84);
  });
});
