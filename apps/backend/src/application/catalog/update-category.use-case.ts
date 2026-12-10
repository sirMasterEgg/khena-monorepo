import type { CategoryStatus } from "@khena/shared";
import type { CategoryWithCount } from "../../domain/catalog/category";
import type { CategoryRepository, NewCategory } from "../../domain/catalog/category.repository";
import type { RoomTypeRepository } from "../../domain/catalog/room-type.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import { assertValidSlug } from "../../domain/shared/slug";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export interface UpdateCategoryInput {
  id: string;
  roomTypeId?: string;
  name?: string;
  slug?: string;
  status?: CategoryStatus;
  sortOrder?: number;
}

export class UpdateCategoryUseCase implements UseCase<UpdateCategoryInput, CategoryWithCount> {
  readonly name = "catalog.category.update";

  constructor(
    private readonly deps: { categories: CategoryRepository; roomTypes: RoomTypeRepository },
  ) {}

  async execute(input: UpdateCategoryInput, ctx: ActionContext): Promise<CategoryWithCount> {
    const existing = await this.deps.categories.findById(input.id);
    if (!existing) throw new NotFoundError("category not found");

    const patch: Partial<Omit<NewCategory, "id">> = {};
    if (input.roomTypeId !== undefined && input.roomTypeId !== existing.roomTypeId) {
      if (!(await this.deps.roomTypes.findById(input.roomTypeId))) {
        throw new NotFoundError("room type not found");
      }
      patch.roomTypeId = input.roomTypeId;
    }
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.status !== undefined) patch.status = input.status;
    if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder;
    if (input.slug !== undefined && input.slug !== existing.slug) {
      assertValidSlug(input.slug);
      const owner = await this.deps.categories.findBySlug(input.slug);
      if (owner && owner.id !== existing.id) throw new ConflictError("slug already exists");
      patch.slug = input.slug;
    }

    await this.deps.categories.update(existing.id, patch, ctx.actor);
    const reloaded = await this.deps.categories.findById(existing.id);
    if (!reloaded) throw new NotFoundError("category not found");
    return reloaded;
  }
}
