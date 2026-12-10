import type { ColorRepository } from "../../domain/catalog/color.repository";
import type { MediaRepository } from "../../domain/media/media.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { UseCase } from "../shared/use-case";
import { type ColorView, toColorView } from "./color-view";

export class GetColorUseCase implements UseCase<{ id: string }, ColorView> {
  readonly name = "catalog.color.get";

  constructor(private readonly deps: { colors: ColorRepository; media: MediaRepository }) {}

  async execute(input: { id: string }): Promise<ColorView> {
    const color = await this.deps.colors.findById(input.id);
    if (!color) throw new NotFoundError("color not found");
    return toColorView(this.deps.media, color);
  }
}
