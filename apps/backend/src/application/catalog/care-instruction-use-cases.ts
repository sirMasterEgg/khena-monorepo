import {
  type CareInstructionRecord,
  type CareInstructionRepository,
  cleanCareInstruction,
} from "../../domain/catalog/care-instruction";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { IdGenerator } from "../ports/id-generator.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

interface Deps {
  careInstructions: CareInstructionRepository;
}

async function assertTextFree(repo: CareInstructionRepository, text: string, exceptId?: string) {
  const owner = await repo.findByText(text);
  if (owner && owner.id !== exceptId) throw new ConflictError("care instruction already exists");
}

async function requireExisting(repo: CareInstructionRepository, id: string) {
  const existing = await repo.findById(id);
  if (!existing) throw new NotFoundError("care instruction not found");
  return existing;
}

export class ListCareInstructionsUseCase implements UseCase<undefined, CareInstructionRecord[]> {
  readonly name = "catalog.care_instruction.list";
  constructor(private readonly deps: Deps) {}
  execute() {
    return this.deps.careInstructions.listAll();
  }
}

export interface CreateCareInstructionInput {
  instruction: string;
  /** Kosong = ditaruh di urutan paling akhir. */
  sortOrder?: number;
}

export class CreateCareInstructionUseCase
  implements UseCase<CreateCareInstructionInput, CareInstructionRecord>
{
  readonly name = "catalog.care_instruction.create";
  constructor(private readonly deps: Deps & { ids: IdGenerator }) {}

  async execute(input: CreateCareInstructionInput, ctx: ActionContext) {
    const repo = this.deps.careInstructions;
    const instruction = cleanCareInstruction(input.instruction);
    await assertTextFree(repo, instruction);
    const sortOrder =
      input.sortOrder ?? Math.max(0, ...(await repo.listAll()).map((c) => c.sortOrder)) + 1;
    return repo.create({ id: this.deps.ids.next(), instruction, sortOrder }, ctx.actor);
  }
}

export interface UpdateCareInstructionInput {
  id: string;
  instruction?: string;
  sortOrder?: number;
}

export class UpdateCareInstructionUseCase
  implements UseCase<UpdateCareInstructionInput, CareInstructionRecord>
{
  readonly name = "catalog.care_instruction.update";
  constructor(private readonly deps: Deps) {}

  async execute(input: UpdateCareInstructionInput, ctx: ActionContext) {
    const repo = this.deps.careInstructions;
    const existing = await requireExisting(repo, input.id);
    const patch: { instruction?: string; sortOrder?: number } = {};
    if (input.instruction !== undefined) {
      patch.instruction = cleanCareInstruction(input.instruction);
      await assertTextFree(repo, patch.instruction, existing.id);
    }
    if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder;
    return repo.update(existing.id, patch, ctx.actor);
  }
}

export class DeleteCareInstructionUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "catalog.care_instruction.delete";
  constructor(private readonly deps: Deps) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const repo = this.deps.careInstructions;
    const existing = await requireExisting(repo, input.id);
    if ((await repo.countProductsUsing(existing.id)) > 0) {
      throw new ConflictError("care instruction is in use");
    }
    await repo.softDelete(existing.id, ctx.actor);
    return { id: existing.id };
  }
}

/**
 * Seed wajib: tanpa daftar ini produk tidak bisa disimpan di webadmin. Hanya mengisi tabel yang
 * KOSONG, supaya perubahan admin (ubah teks, hapus) tidak ditimpa seed berikutnya.
 */
export class SeedDefaultCareInstructionsUseCase
  implements UseCase<{ instructions: readonly string[] }, { inserted: number }>
{
  readonly name = "catalog.care_instruction.seed_default";
  constructor(private readonly deps: Deps & { ids: IdGenerator }) {}

  async execute(input: { instructions: readonly string[] }, ctx: ActionContext) {
    const repo = this.deps.careInstructions;
    if ((await repo.listAll()).length > 0) return { inserted: 0 };
    for (const [index, raw] of input.instructions.entries()) {
      await repo.create(
        { id: this.deps.ids.next(), instruction: cleanCareInstruction(raw), sortOrder: index + 1 },
        ctx.actor,
      );
    }
    return { inserted: input.instructions.length };
  }
}
