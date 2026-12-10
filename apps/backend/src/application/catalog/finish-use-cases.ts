import type { Finish } from "../../domain/catalog/finish";
import type { FinishRepository } from "../../domain/catalog/finish.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import type { IdGenerator } from "../ports/id-generator.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export class ListFinishesUseCase implements UseCase<PageQuery, Paginated<Finish>> {
  readonly name = "catalog.finish.list";
  constructor(private readonly deps: { finishes: FinishRepository }) {}
  execute(input: PageQuery) {
    return this.deps.finishes.list(input);
  }
}

export class CreateFinishUseCase implements UseCase<{ name: string }, Finish> {
  readonly name = "catalog.finish.create";
  constructor(private readonly deps: { finishes: FinishRepository; ids: IdGenerator }) {}

  async execute(input: { name: string }, ctx: ActionContext): Promise<Finish> {
    const name = input.name.trim();
    if (await this.deps.finishes.findByName(name)) throw new ConflictError("finish already exists");
    return this.deps.finishes.create({ id: this.deps.ids.next(), name }, ctx.actor);
  }
}

export class DeleteFinishUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "catalog.finish.delete";
  constructor(private readonly deps: { finishes: FinishRepository }) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const existing = await this.deps.finishes.findById(input.id);
    if (!existing) throw new NotFoundError("finish not found");
    if ((await this.deps.finishes.countActiveColors(existing.id)) > 0) {
      throw new ConflictError("finish is in use");
    }
    await this.deps.finishes.softDelete(existing.id, ctx.actor);
    return { id: existing.id };
  }
}
