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
