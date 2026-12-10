export interface CareInstruction {
  id: string;
  instruction: string;
  sortOrder: number;
}

export interface CareInstructionRepository {
  /** Urut sortOrder lalu teks. */
  listAll(): Promise<CareInstruction[]>;
}
