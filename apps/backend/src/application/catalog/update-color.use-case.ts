import type { Color } from "../../domain/catalog/color";
import { normalizeHexCode } from "../../domain/catalog/color";
import type { ColorRepository, NewColor } from "../../domain/catalog/color.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export interface UpdateColorInput {
  id: string;
  name?: string;
  hexCode?: string;
}

export class UpdateColorUseCase implements UseCase<UpdateColorInput, Color> {
  readonly name = "catalog.color.update";

  constructor(private readonly deps: { colors: ColorRepository }) {}

  async execute(input: UpdateColorInput, ctx: ActionContext): Promise<Color> {
    const existing = await this.deps.colors.findById(input.id);
    if (!existing) throw new NotFoundError("color not found");

    const patch: Partial<Omit<NewColor, "id">> = {};
    if (input.hexCode !== undefined) patch.hexCode = normalizeHexCode(input.hexCode);
    if (input.name !== undefined) {
      const name = input.name.trim();
      const owner = await this.deps.colors.findByName(name);
      if (owner && owner.id !== existing.id) throw new ConflictError("color name already exists");
      patch.name = name;
    }
    return this.deps.colors.update(existing.id, patch, ctx.actor);
  }
}
