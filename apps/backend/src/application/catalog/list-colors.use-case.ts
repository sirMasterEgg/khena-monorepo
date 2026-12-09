import type { Color } from "../../domain/catalog/color";
import type { ColorListQuery, ColorRepository } from "../../domain/catalog/color.repository";
import type { Paginated } from "../../domain/shared/pagination";
import type { UseCase } from "../shared/use-case";

export class ListColorsUseCase implements UseCase<ColorListQuery, Paginated<Color>> {
  readonly name = "catalog.color.list";

  constructor(private readonly deps: { colors: ColorRepository }) {}

  execute(input: ColorListQuery) {
    return this.deps.colors.list(input);
  }
}
