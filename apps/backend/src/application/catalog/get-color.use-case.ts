import type { Color } from "../../domain/catalog/color";
import type { ColorRepository } from "../../domain/catalog/color.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { UseCase } from "../shared/use-case";

export class GetColorUseCase implements UseCase<{ id: string }, Color> {
  readonly name = "catalog.color.get";

  constructor(private readonly deps: { colors: ColorRepository }) {}

  async execute(input: { id: string }): Promise<Color> {
    const color = await this.deps.colors.findById(input.id);
    if (!color) throw new NotFoundError("color not found");
    return color;
  }
}
