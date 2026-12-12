import type {
  CareInstructionInput,
  CareInstructionRepository,
} from "../ports/care-instruction-repository.port";

const clean = (input: CareInstructionInput): CareInstructionInput => ({
  ...input,
  instruction: input.instruction.trim(),
});

export const createCareInstruction = (
  repo: CareInstructionRepository,
  input: CareInstructionInput,
) => repo.create(clean(input));
export const updateCareInstruction = (
  repo: CareInstructionRepository,
  id: string,
  input: CareInstructionInput,
) => repo.update(id, clean(input));
export const deleteCareInstruction = (repo: CareInstructionRepository, id: string) =>
  repo.remove(id);
