import dayjs from "dayjs";

/** "2026-06-19" → "Updated 19 Jun 2026" */
export function formatUpdatedAt(date: string) {
  return `Updated ${dayjs(date).format("D MMM YYYY")}`;
}

/** Sama dengan storefront: di bawah 1 MiB dalam KB, selebihnya MB satu desimal. */
export function formatFileSize(bytes: number) {
  if (bytes < 1_048_576) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1_048_576).toFixed(1)} MB`;
}
