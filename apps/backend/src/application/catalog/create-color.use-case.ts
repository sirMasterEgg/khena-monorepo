import { normalizeHexCode } from "../../domain/catalog/color";
import type { ColorRepository } from "../../domain/catalog/color.repository";
import type { FinishRepository } from "../../domain/catalog/finish.repository";
import type { MediaRepository } from "../../domain/media/media.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import { assertReadyImage } from "../media/media-guards";
import type { IdGenerator } from "../ports/id-generator.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { type ColorView, toColorView } from "./color-view";

export interface CreateColorInput {
  name: string;
  hexCode: string;
  finishId?: string | null;
  swatchMediaId?: string | null;
  notes?: string | null;
}

export class CreateColorUseCase implements UseCase<CreateColorInput, ColorView> {
  readonly name = "catalog.color.create";

  constructor(
    private readonly deps: {
      colors: ColorRepository;
      finishes: FinishRepository;
      media: MediaRepository;
      ids: IdGenerator;
    },
  ) {}

  async execute(input: CreateColorInput, ctx: ActionContext): Promise<ColorView> {
    const hexCode = normalizeHexCode(input.hexCode);
    const name = input.name.trim();
    if (await this.deps.colors.findByName(name)) {
      throw new ConflictError("color name already exists");
    }
    const finishId = input.finishId ?? null;
    if (finishId && !(await this.deps.finishes.findById(finishId))) {
      throw new NotFoundError("finish not found");
    }
    const swatchMediaId = input.swatchMediaId ?? null;
    if (swatchMediaId) await assertReadyImage(this.deps.media, swatchMediaId);
    const created = await this.deps.colors.create(
      {
        id: this.deps.ids.next(),
        name,
        hexCode,
        finishId,
        swatchMediaId,
        notes: input.notes?.trim() || null,
      },
      ctx.actor,
    );
    return toColorView(this.deps.media, created);
  }
}
