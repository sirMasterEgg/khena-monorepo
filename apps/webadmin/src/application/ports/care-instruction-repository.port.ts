import type { CareInstructionDto } from "@khena/shared";

export interface CareInstructionRepository {
  list(): Promise<CareInstructionDto[]>;
}
