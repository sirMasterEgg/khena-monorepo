import type { Color } from "../../domain/catalog/color";
import { normalizeHexCode } from "../../domain/catalog/color";
import type { ColorRepository } from "../../domain/catalog/color.repository";
import { ConflictError } from "../../domain/shared/errors";
import type { IdGenerator } from "../ports/id-generator.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export interface CreateColorInput {
  name: string;
  hexCode: string;
}

export class CreateColorUseCase implements UseCase<CreateColorInput, Color> {
  readonly name = "catalog.color.create";

  constructor(private readonly deps: { colors: ColorRepository; ids: IdGenerator }) {}

  async execute(input: CreateColorInput, ctx: ActionContext): Promise<Color> {
    const hexCode = normalizeHexCode(input.hexCode);
    const name = input.name.trim();
    if (await this.deps.colors.findByName(name)) {
      throw new ConflictError("color name already exists");
    }
    return this.deps.colors.create({ id: this.deps.ids.next(), name, hexCode }, ctx.actor);
  }
}
