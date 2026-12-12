const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function formatRupiah(value: number): string {
  return rupiah.format(value);
}

/** ISO UTC → waktu Asia/Jakarta. */
export function formatDateTime(iso: string | null): string {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));
}
/** "Rp 1.500.000" (default id-ID) -> "IDR 1.500.000" sesuai desain — bagian 2.5 issue.md. */
export function formatIDR(amount: number): string {
  const grouped = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(amount)
    .replace(/^\D+/, "");

  return `IDR ${grouped}`;
}

const DIMENSION_ORDER = ["w", "d", "h"];
const DIMENSION_LABELS: Record<string, string> = { w: "W", d: "D", h: "H" };

/** `{ w: 220, d: 90, h: 75 }` -> `"W 220 × D 90 × H 75 cm"`. */
export function formatDimensions(dimensions: Record<string, string | number>): string {
  const keys = Object.keys(dimensions);
  const orderedKeys = [
    ...DIMENSION_ORDER.filter((key) => keys.includes(key)),
    ...keys.filter((key) => !DIMENSION_ORDER.includes(key)),
  ];

  const parts = orderedKeys.map((key) => {
    const label = DIMENSION_LABELS[key] ?? key.toUpperCase();
    return `${label} ${dimensions[key]}`;
  });

  return `${parts.join(" × ")} cm`;
}

/** Tanggal order untuk UI Inggris, waktu Asia/Jakarta (zona toko). */
export function formatOrderDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));
}

/** 13002342 -> "12.4 MB"; di bawah 1 MiB dalam KB. Rumus sama dengan webadmin. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1_048_576) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1_048_576).toFixed(1)} MB`;
}

/** Gram (satuan API) -> "40 kg" / "12.5 kg": paling banyak satu desimal, tanpa ".0". */
export function formatWeightKg(grams: number): string {
  return `${Math.round(grams / 100) / 10} kg`;
}

/** `1 Piece` / `3 Pieces`: jamak hanya untuk n selain 1. */
export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
