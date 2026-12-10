import type { RoomType, RoomTypeWithCount } from "../../domain/catalog/room-type";
import type { RoomTypeRepository } from "../../domain/catalog/room-type.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import { assertValidSlug, slugify } from "../../domain/shared/slug";
import type { IdGenerator } from "../ports/id-generator.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export class ListRoomTypesUseCase
  implements UseCase<PageQuery & { search?: string }, Paginated<RoomTypeWithCount>>
{
  readonly name = "catalog.room_type.list";
  constructor(private readonly deps: { roomTypes: RoomTypeRepository }) {}
  execute(input: PageQuery & { search?: string }) {
    return this.deps.roomTypes.list(input);
  }
}

export interface CreateRoomTypeInput {
  name: string;
  slug?: string;
  sortOrder?: number;
}

export class CreateRoomTypeUseCase implements UseCase<CreateRoomTypeInput, RoomType> {
  readonly name = "catalog.room_type.create";
  constructor(private readonly deps: { roomTypes: RoomTypeRepository; ids: IdGenerator }) {}

  async execute(input: CreateRoomTypeInput, ctx: ActionContext): Promise<RoomType> {
    const slug = input.slug?.trim() || slugify(input.name);
    assertValidSlug(slug);
    if (await this.deps.roomTypes.findBySlug(slug)) throw new ConflictError("slug already exists");
    return this.deps.roomTypes.create(
      {
        id: this.deps.ids.next(),
        name: input.name.trim(),
        slug,
        sortOrder: input.sortOrder ?? 0,
      },
      ctx.actor,
    );
  }
}

export interface UpdateRoomTypeInput {
  id: string;
  name?: string;
  slug?: string;
  sortOrder?: number;
}

export class UpdateRoomTypeUseCase implements UseCase<UpdateRoomTypeInput, RoomType> {
  readonly name = "catalog.room_type.update";
  constructor(private readonly deps: { roomTypes: RoomTypeRepository }) {}

  async execute(input: UpdateRoomTypeInput, ctx: ActionContext): Promise<RoomType> {
    const existing = await this.deps.roomTypes.findById(input.id);
    if (!existing) throw new NotFoundError("room type not found");
    const patch: { name?: string; slug?: string; sortOrder?: number } = {};
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder;
    if (input.slug !== undefined && input.slug !== existing.slug) {
      assertValidSlug(input.slug);
      const owner = await this.deps.roomTypes.findBySlug(input.slug);
      if (owner && owner.id !== existing.id) throw new ConflictError("slug already exists");
      patch.slug = input.slug;
    }
    return this.deps.roomTypes.update(existing.id, patch, ctx.actor);
  }
}

export class DeleteRoomTypeUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "catalog.room_type.delete";
  constructor(private readonly deps: { roomTypes: RoomTypeRepository }) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const existing = await this.deps.roomTypes.findById(input.id);
    if (!existing) throw new NotFoundError("room type not found");
    if (existing.categoryCount > 0) throw new ConflictError("room type is in use");
    await this.deps.roomTypes.softDelete(existing.id, ctx.actor);
    return { id: existing.id };
  }
}
