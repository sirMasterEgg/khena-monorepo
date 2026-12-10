/**
 * Bentuk kanonik hex di form: tepat 6 digit TANPA "#" (backend menyimpan "#RRGGBB";
 * pemetaannya ada di application/catalog/finish-colors.ts).
 */
export const HEX_PATTERN = /^[0-9a-fA-F]{6}$/;

/** Buang karakter non-hex, potong 6, lowercase. "#FF0000" → "ff0000". */
export function sanitizeHexInput(raw: string): string {
  return raw
    .replace(/[^0-9a-fA-F]/g, "")
    .slice(0, 6)
    .toLowerCase();
}

/** "b23a2f" → "#b23a2f" (untuk CSS dan tampilan). */
export function withHash(hexCode: string): string {
  return `#${hexCode.replace(/^#/, "")}`;
}

/** "b23a2f" → "#B23A2F" (bentuk yang diterima backend). */
export function toApiHex(hexCode: string): string {
  return withHash(hexCode).toUpperCase();
}
