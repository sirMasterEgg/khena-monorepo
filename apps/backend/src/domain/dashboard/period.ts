import type { DashboardGroupBy, DashboardPeriod } from "@khena/shared";
import { assertValidDate } from "../purchasing/purchase-order";
import { addDays, daysBetween, mondayOf } from "../shared/calendar";
import { BusinessRuleError } from "../shared/errors";

/** Rentang inklusif `YYYY-MM-DD` (kalender Asia/Jakarta). */
export interface DateRange {
  startDate: string;
  endDate: string;
}

export interface ResolvedPeriod extends DateRange {
  groupBy: DashboardGroupBy;
}

/** Batas jumlah bucket supaya satu request tidak membuat ribuan titik grafik. */
export const MAX_BUCKETS = 400;

const pad = (n: number) => String(n).padStart(2, "0");

/** Tanggal 1 pada bulan yang memuat `day`. */
export function startOfMonth(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

/** Tanggal 1 pada bulan ke-`months` setelah bulan `day`. */
export function addMonths(day: string, months: number): string {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7)) - 1 + months;
  const date = new Date(Date.UTC(year, month, 1));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-01`;
}

/** Hari terakhir pada bulan yang memuat `day`. */
export function endOfMonth(day: string): string {
  return addDays(addMonths(day, 1), -1);
}

/** Rentang preset dari hari ini: minggu (Senin-Minggu), bulan, kuartal, atau tahun kalender. */
export function rangeForPeriod(period: DashboardPeriod, today: string): DateRange {
  switch (period) {
    case "week": {
      const monday = mondayOf(today);
      return { startDate: monday, endDate: addDays(monday, 6) };
    }
    case "month":
      return { startDate: startOfMonth(today), endDate: endOfMonth(today) };
    case "quarter": {
      const month = Number(today.slice(5, 7)) - 1;
      const start = `${today.slice(0, 4)}-${pad(Math.floor(month / 3) * 3 + 1)}-01`;
      return { startDate: start, endDate: endOfMonth(addMonths(start, 2)) };
    }
    case "year":
      return { startDate: `${today.slice(0, 4)}-01-01`, endDate: `${today.slice(0, 4)}-12-31` };
  }
}

/** Bucket bawaan: tahun per bulan (12 titik), selainnya per hari. */
export function defaultGroupBy(period: DashboardPeriod | undefined): DashboardGroupBy {
  return period === "year" ? "month" : "day";
}

/** Semua periode bucket dalam rentang, sekalipun tidak ada datanya. */
export function buildBucketPeriods(range: DateRange, groupBy: DashboardGroupBy): string[] {
  const periods: string[] = [];
  if (groupBy === "day") {
    for (let day = range.startDate; day <= range.endDate; day = addDays(day, 1)) periods.push(day);
  } else if (groupBy === "week") {
    for (let day = mondayOf(range.startDate); day <= range.endDate; day = addDays(day, 7)) {
      periods.push(day);
    }
  } else {
    for (let day = startOfMonth(range.startDate); day <= range.endDate; day = addMonths(day, 1)) {
      periods.push(day);
    }
  }
  return periods;
}

export interface PeriodInput {
  period?: DashboardPeriod;
  startDate?: string;
  endDate?: string;
  groupBy?: DashboardGroupBy;
}

/**
 * Menentukan rentang dan granularitas dari input query. `startDate` + `endDate` (rentang kustom)
 * mengalahkan `period`; tanpa keduanya dipakai minggu ini (bawaan filter lama).
 */
export function resolvePeriod(input: PeriodInput, today: string): ResolvedPeriod {
  const custom = input.startDate !== undefined || input.endDate !== undefined;
  let range: DateRange;
  if (custom) {
    if (input.startDate === undefined || input.endDate === undefined) {
      throw new BusinessRuleError("start date and end date must be given together");
    }
    assertValidDate(input.startDate);
    assertValidDate(input.endDate);
    range = { startDate: input.startDate, endDate: input.endDate };
  } else {
    range = rangeForPeriod(input.period ?? "week", today);
  }
  if (range.startDate > range.endDate) {
    throw new BusinessRuleError("start date must be before or equal to end date");
  }
  const groupBy = input.groupBy ?? defaultGroupBy(custom ? undefined : input.period);
  if (buildBucketPeriodsCount(range, groupBy) > MAX_BUCKETS) {
    throw new BusinessRuleError("date range is too large for the chosen grouping");
  }
  return { ...range, groupBy };
}

/** Jumlah bucket tanpa membangun array-nya (pemeriksaan batas yang murah). */
function buildBucketPeriodsCount(range: DateRange, groupBy: DashboardGroupBy): number {
  const days = daysBetween(range.startDate, range.endDate) + 1;
  if (groupBy === "day") return days;
  return groupBy === "week" ? Math.ceil(days / 7) + 1 : Math.ceil(days / 28) + 1;
}
