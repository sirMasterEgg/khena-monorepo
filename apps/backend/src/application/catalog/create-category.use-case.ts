import type { CategoryStatus } from "@khena/shared";
import type { CategoryWithCount } from "../../domain/catalog/category";
import type { CategoryRepository } from "../../domain/catalog/category.repository";
import type { RoomTypeRepository } from "../../domain/catalog/room-type.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import { assertValidSlug, slugify } from "../../domain/shared/slug";
import type { IdGenerator } from "../ports/id-generator.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export interface CreateCategoryInput {
  roomTypeId: string;
  name: string;
  slug?: string;
  status: CategoryStatus;
  sortOrder?: number;
}

export class CreateCategoryUseCase implements UseCase<CreateCategoryInput, CategoryWithCount> {
  readonly name = "catalog.category.create";

  constructor(
    private readonly deps: {
      categories: CategoryRepository;
      roomTypes: RoomTypeRepository;
      ids: IdGenerator;
    },
  ) {}

  async execute(input: CreateCategoryInput, ctx: ActionContext): Promise<CategoryWithCount> {
    const roomType = await this.deps.roomTypes.findById(input.roomTypeId);
    if (!roomType) throw new NotFoundError("room type not found");
    const slug = input.slug?.trim() || slugify(input.name);
    assertValidSlug(slug);
    if (await this.deps.categories.findBySlug(slug)) {
      throw new ConflictError("slug already exists");
    }
    const created = await this.deps.categories.create(
      {
        id: this.deps.ids.next(),
        roomTypeId: roomType.id,
        name: input.name.trim(),
        slug,
        status: input.status,
        sortOrder: input.sortOrder ?? 0,
      },
      ctx.actor,
    );
    return { ...created, roomType: { id: roomType.id, name: roomType.name }, productCount: 0 };
  }
}
