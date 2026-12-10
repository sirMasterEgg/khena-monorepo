import type {
  CareInstruction,
  CareInstructionRepository,
} from "../../domain/catalog/care-instruction";
import type { UseCase } from "../shared/use-case";

export class ListCareInstructionsUseCase implements UseCase<undefined, CareInstruction[]> {
  readonly name = "catalog.care_instruction.list";
  constructor(private readonly deps: { careInstructions: CareInstructionRepository }) {}
  execute() {
    return this.deps.careInstructions.listAll();
  }
}
