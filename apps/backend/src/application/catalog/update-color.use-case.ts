import type { Color } from "../../domain/catalog/color";
import { normalizeHexCode } from "../../domain/catalog/color";
import type { ColorRepository, NewColor } from "../../domain/catalog/color.repository";
import type { FinishRepository } from "../../domain/catalog/finish.repository";
import type { MediaRepository } from "../../domain/media/media.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import { assertReadyImage } from "../media/media-guards";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { type ColorView, toColorView } from "./color-view";

export interface UpdateColorInput {
  id: string;
  name?: string;
  hexCode?: string;
  finishId?: string | null;
  swatchMediaId?: string | null;
  notes?: string | null;
}

export class UpdateColorUseCase implements UseCase<UpdateColorInput, ColorView> {
  readonly name = "catalog.color.update";

  constructor(
    private readonly deps: {
      colors: ColorRepository;
      finishes: FinishRepository;
      media: MediaRepository;
    },
  ) {}

  async execute(input: UpdateColorInput, ctx: ActionContext): Promise<ColorView> {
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
    if (input.finishId !== undefined) {
      if (input.finishId && !(await this.deps.finishes.findById(input.finishId))) {
        throw new NotFoundError("finish not found");
      }
      patch.finishId = input.finishId;
    }
    if (input.swatchMediaId !== undefined) {
      if (input.swatchMediaId) await assertReadyImage(this.deps.media, input.swatchMediaId);
      patch.swatchMediaId = input.swatchMediaId;
    }
    if (input.notes !== undefined) patch.notes = input.notes?.trim() || null;
    const updated = await this.deps.colors.update(existing.id, patch, ctx.actor);
    return toColorView(this.deps.media, updated);
  }
}
