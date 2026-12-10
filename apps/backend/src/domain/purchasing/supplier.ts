import type { AuditInfo } from "../shared/audit";

export interface Supplier extends AuditInfo {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  note: string | null;
}

/** Email disimpan lowercase dan tanpa spasi pinggir; string kosong dianggap tidak diisi. */
export function normalizeEmail(email: string | null | undefined): string | null {
  const value = email?.trim().toLowerCase();
  return value ? value : null;
}

/** Teks opsional: trim, string kosong menjadi null. */
export function normalizeOptionalText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
