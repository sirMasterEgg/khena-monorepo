import type { Actor } from "../shared/actor";
import { BusinessRuleError } from "../shared/errors";

export interface CareInstruction {
  id: string;
  instruction: string;
  sortOrder: number;
}

export interface CareInstructionRecord extends CareInstruction {
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}

export const CARE_INSTRUCTION_MIN_LENGTH = 3;
export const CARE_INSTRUCTION_MAX_LENGTH = 255;

/** Teks perawatan yang tampil di halaman produk: dipangkas, 3–255 karakter. */
export function cleanCareInstruction(raw: string): string {
  const text = raw.trim();
  if (text.length < CARE_INSTRUCTION_MIN_LENGTH || text.length > CARE_INSTRUCTION_MAX_LENGTH) {
    throw new BusinessRuleError("invalid care instruction");
  }
  return text;
}

export interface CareInstructionRepository {
  /** Urut sortOrder lalu teks. */
  listAll(): Promise<CareInstructionRecord[]>;
  findById(id: string): Promise<CareInstructionRecord | null>;
  /** Pencocokan tanpa membedakan huruf besar/kecil. */
  findByText(instruction: string): Promise<CareInstructionRecord | null>;
  create(data: CareInstruction, actor: Actor): Promise<CareInstructionRecord>;
  update(
    id: string,
    patch: { instruction?: string; sortOrder?: number },
    actor: Actor,
  ): Promise<CareInstructionRecord>;
  softDelete(id: string, actor: Actor): Promise<void>;
  /** Jumlah produk tidak terhapus yang masih memakai care instruction ini. */
  countProductsUsing(id: string): Promise<number>;
}
