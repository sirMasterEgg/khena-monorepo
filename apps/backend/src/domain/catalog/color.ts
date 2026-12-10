import { BusinessRuleError } from "../shared/errors";

export interface Color {
  id: string;
  name: string;
  hexCode: string; // "#RRGGBB" huruf besar
  finish: { id: string; name: string } | null;
  swatchMediaId: string | null;
  notes: string | null;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}

const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

/** "#a1b2c3" → "#A1B2C3". Format selain #RRGGBB ditolak. */
export function normalizeHexCode(hexCode: string): string {
  const trimmed = hexCode.trim();
  if (!HEX_PATTERN.test(trimmed)) throw new BusinessRuleError("invalid hex code");
  return trimmed.toUpperCase();
}
