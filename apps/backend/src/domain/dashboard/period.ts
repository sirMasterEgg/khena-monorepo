import type { DashboardGroupBy } from "@khena/shared";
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
  startDate?: string;
  endDate?: string;
  groupBy?: DashboardGroupBy;
}

/** Jumlah hari bawaan rentang dashboard lama (30 hari berakhir hari ini). */
export const DEFAULT_RANGE_DAYS = 30;

/**
 * Menentukan rentang dan granularitas (mengikuti backend lama): `endDate` bawaan hari ini,
 * `startDate` bawaan `endDate` - 29 hari, `groupBy` bawaan `day`.
 */
export function resolvePeriod(input: PeriodInput, today: string): ResolvedPeriod {
  if (input.startDate !== undefined) assertValidDate(input.startDate);
  if (input.endDate !== undefined) assertValidDate(input.endDate);
  const endDate = input.endDate ?? today;
  const startDate = input.startDate ?? addDays(endDate, -(DEFAULT_RANGE_DAYS - 1));
  if (startDate > endDate) {
    throw new BusinessRuleError("start date must be before or equal to end date");
  }
  const range = { startDate, endDate };
  const groupBy = input.groupBy ?? "day";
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
