import type { ColorRepository } from "../../domain/catalog/color.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export class DeleteColorUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "catalog.color.delete";

  constructor(private readonly deps: { colors: ColorRepository }) {}

  async execute(input: { id: string }, ctx: ActionContext): Promise<{ id: string }> {
    const color = await this.deps.colors.findById(input.id);
    if (!color) throw new NotFoundError("color not found");
    if ((await this.deps.colors.countActiveVariants(color.id)) > 0) {
      throw new ConflictError("color is in use");
    }
    await this.deps.colors.softDelete(color.id, ctx.actor);
    return { id: color.id };
  }
}
