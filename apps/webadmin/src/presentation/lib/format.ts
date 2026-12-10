import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import "dayjs/locale/id";

dayjs.extend(utc);
dayjs.extend(timezone);

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function formatRupiah(value: number): string {
  return rupiah.format(value);
}

/** ISO UTC dari API → waktu Asia/Jakarta. */
export function formatDateTime(iso: string | null): string {
  if (!iso) return "-";
  return dayjs(iso).tz("Asia/Jakarta").locale("id").format("DD MMM YYYY HH:mm");
}

/** `admin:<id>` milik admin yang sedang login ditampilkan sebagai "Anda". */
export function formatActor(actor: string, currentAdminId: string | undefined): string {
  return currentAdminId && actor === `admin:${currentAdminId}` ? "Anda" : actor;
}

// ---- Dari backpanel lama (instruksi 10) ----

/** Format angka Rupiah, mis. formatIDR(12450000) → "Rp 12.450.000". */
export function formatIDR(value: number): string {
  return formatRupiah(value);
}

/**
 * Rupiah ringkas untuk label sumbu grafik supaya tidak melebar & overflow.
 * mis. 4500000 → "Rp 4,5jt", 420000000 → "Rp 420jt", 12000 → "Rp 12rb".
 */
export function formatIDRCompact(value: number): string {
  const opts = { maximumFractionDigits: 1 } as const;
  if (value >= 1_000_000_000) {
    return `Rp ${(value / 1_000_000_000).toLocaleString("id-ID", opts)}m`;
  }
  if (value >= 1_000_000) {
    return `Rp ${(value / 1_000_000).toLocaleString("id-ID", opts)}jt`;
  }
  if (value >= 1_000) {
    return `Rp ${Math.round(value / 1_000).toLocaleString("id-ID")}rb`;
  }
  return `Rp ${value}`;
}

export function titleCase(s: string): string {
  return s
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export function sentenceCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}
