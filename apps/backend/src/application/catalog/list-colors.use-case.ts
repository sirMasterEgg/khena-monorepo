import type { ColorListQuery, ColorRepository } from "../../domain/catalog/color.repository";
import type { MediaRepository } from "../../domain/media/media.repository";
import type { Paginated } from "../../domain/shared/pagination";
import type { UseCase } from "../shared/use-case";
import { type ColorView, toColorView } from "./color-view";

export class ListColorsUseCase implements UseCase<ColorListQuery, Paginated<ColorView>> {
  readonly name = "catalog.color.list";

  constructor(private readonly deps: { colors: ColorRepository; media: MediaRepository }) {}

  async execute(input: ColorListQuery): Promise<Paginated<ColorView>> {
    const page = await this.deps.colors.list(input);
    const items = await Promise.all(page.items.map((c) => toColorView(this.deps.media, c)));
    return { ...page, items };
  }
}
