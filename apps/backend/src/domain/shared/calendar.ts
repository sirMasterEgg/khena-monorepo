/** Zona bisnis: tanggal "hari ini" selalu menurut Asia/Jakarta (UTC+7, tanpa DST). */
const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Tanggal kalender Jakarta dari sebuah instan, format `YYYY-MM-DD`. */
export function jakartaDay(instant: Date): string {
  return new Date(instant.getTime() + JAKARTA_OFFSET_MS).toISOString().slice(0, 10);
}

/** Tengah hari (12:00 Jakarta): tanggal UTC-nya sama dengan tanggal Jakarta, aman untuk periode invoice. */
export function jakartaNoon(day: string): Date {
  return new Date(Date.parse(`${day}T12:00:00.000Z`) - JAKARTA_OFFSET_MS);
}

/** Awal hari (00:00 Jakarta) untuk tanggal `YYYY-MM-DD`, sebagai instan UTC. */
export function jakartaStartOfDay(day: string): Date {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) - JAKARTA_OFFSET_MS);
}

/** Tambah (atau kurangi) hari pada tanggal `YYYY-MM-DD`. */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Senin (awal minggu) dari minggu yang memuat tanggal `YYYY-MM-DD`. */
export function mondayOf(day: string): string {
  const weekday = new Date(`${day}T00:00:00.000Z`).getUTCDay(); // 0 = Minggu
  return addDays(day, -((weekday + 6) % 7));
}

/** Selisih hari kalender `to - from`. */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY_MS,
  );
}
