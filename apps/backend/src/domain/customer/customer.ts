import type { CustomerSegment } from "@khena/shared";

export interface Customer {
  id: string;
  name: string;
  /** Selalu lowercase. */
  email: string;
  phone: string;
  totalOrder: number;
  lifetimeValue: number;
  lastOrderAt: Date | null;
  joinedAt: Date;
  internalNotes: string | null;
  /** Tautan ke akun website. Kolom internal: tidak pernah muncul di DTO. */
  userId: string | null;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}

/** Customer beserta jumlah order `completed` 12 bulan terakhir (bahan penentu segmen). */
export interface CustomerWithRecent extends Customer {
  recentCompletedOrders: number;
}

/** Ambang segmen (sama dengan CASE di backend lama). */
export const VIP_LIFETIME_VALUE = 100_000_000;
export const LOYAL_MIN_RECENT_ORDERS = 3;
export const NEW_CUSTOMER_DAYS = 30;
export const LOYAL_WINDOW_MONTHS = 12;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Satu-satunya penentu VIP: dipakai segmen customer dan sasaran diskon `vip_customer`. */
export function isVipLifetimeValue(lifetimeValue: number): boolean {
  return lifetimeValue >= VIP_LIFETIME_VALUE;
}

/** Urutan cek: vip, loyal, new, regular. */
export function resolveCustomerSegment(
  input: { lifetimeValue: number; recentCompletedOrders: number; joinedAt: Date },
  now: Date,
): CustomerSegment {
  if (isVipLifetimeValue(input.lifetimeValue)) return "vip";
  if (input.recentCompletedOrders >= LOYAL_MIN_RECENT_ORDERS) return "loyal";
  if (input.joinedAt.getTime() >= now.getTime() - NEW_CUSTOMER_DAYS * DAY_MS) return "new";
  return "regular";
}

/** Awal jendela 12 bulan terakhir (UTC), dipakai menghitung order `completed` terbaru. */
export function loyalWindowStart(now: Date): Date {
  const start = new Date(now.getTime());
  start.setUTCMonth(start.getUTCMonth() - LOYAL_WINDOW_MONTHS);
  return start;
}

export function averageOrder(totalOrder: number, lifetimeValue: number): number {
  return totalOrder === 0 ? 0 : Math.round(lifetimeValue / totalOrder);
}

export function normalizeCustomerEmail(email: string): string {
  return email.trim().toLowerCase();
}
