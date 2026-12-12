import type { AdminCareInstructionDto } from "@khena/shared";

export interface CareInstructionInput {
  instruction: string;
  /** Kosong = backend menaruhnya di urutan terakhir. */
  sortOrder?: number;
}

export interface CareInstructionRepository {
  list(): Promise<AdminCareInstructionDto[]>;
  create(input: CareInstructionInput): Promise<AdminCareInstructionDto>;
  update(id: string, input: CareInstructionInput): Promise<AdminCareInstructionDto>;
  remove(id: string): Promise<void>;
}
