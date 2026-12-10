import type { CollectionStatus } from "@khena/shared";
import type {
  Collection,
  CollectionItem,
  CollectionListItem,
  CollectionStats,
} from "../../domain/collection/collection";
import type {
  CollectionListQuery,
  CollectionRepository,
} from "../../domain/collection/collection.repository";
import type { MediaFile } from "../../domain/media/media";
import type { MediaRepository } from "../../domain/media/media.repository";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { Paginated } from "../../domain/shared/pagination";
import { assertValidSlug, slugify } from "../../domain/shared/slug";
import { assertReadyImage } from "../media/media-guards";
import type { IdGenerator } from "../ports/id-generator.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

/** Collection beserta media cover/banner (diselesaikan di application). */
export type CollectionView = (Collection | CollectionListItem) & {
  coverImage: MediaFile | null;
  bannerImage: MediaFile | null;
};
export type CollectionListView = CollectionListItem & CollectionView;
export type CollectionDetailView = CollectionView & {
  totalProducts: number;
  items: CollectionItem[];
};

async function withMedia<T extends Collection>(
  media: MediaRepository,
  collection: T,
): Promise<T & { coverImage: MediaFile | null; bannerImage: MediaFile | null }> {
  const [coverImage, bannerImage] = await Promise.all([
    collection.coverMediaId ? media.findById(collection.coverMediaId) : null,
    collection.bannerMediaId ? media.findById(collection.bannerMediaId) : null,
  ]);
  return { ...collection, coverImage, bannerImage };
}

async function assertVariants(repo: CollectionRepository, variantIds: string[]) {
  if (new Set(variantIds).size !== variantIds.length) {
    throw new BusinessRuleError("duplicate variant in collection");
  }
  const found = new Set(await repo.findActiveVariantIds(variantIds));
  for (const id of variantIds) {
    if (!found.has(id)) throw new NotFoundError(`variant ${id} not found`);
  }
}

export class ListCollectionsUseCase
  implements UseCase<CollectionListQuery, Paginated<CollectionListView>>
{
  readonly name = "collection.list";
  constructor(
    private readonly deps: { collections: CollectionRepository; media: MediaRepository },
  ) {}

  async execute(input: CollectionListQuery) {
    const page = await this.deps.collections.list(input);
    const items = await Promise.all(page.items.map((c) => withMedia(this.deps.media, c)));
    return { ...page, items };
  }
}

export class GetCollectionUseCase implements UseCase<{ id: string }, CollectionDetailView> {
  readonly name = "collection.get";
  constructor(
    private readonly deps: { collections: CollectionRepository; media: MediaRepository },
  ) {}

  async execute(input: { id: string }): Promise<CollectionDetailView> {
    const collection = await this.deps.collections.findById(input.id);
    if (!collection) throw new NotFoundError("collection not found");
    const [view, items] = await Promise.all([
      withMedia(this.deps.media, collection),
      this.deps.collections.listItems(collection.id),
    ]);
    return { ...view, totalProducts: items.length, items };
  }
}

export class CollectionStatsUseCase implements UseCase<undefined, CollectionStats> {
  readonly name = "collection.stats";
  constructor(private readonly deps: { collections: CollectionRepository }) {}
  execute() {
    return this.deps.collections.stats();
  }
}

export interface CreateCollectionInput {
  name: string;
  slug?: string;
  description?: string | null;
  coverMediaId?: string | null;
  bannerMediaId?: string | null;
  status: CollectionStatus;
  /** Varian terurut; urutan array = urutan tampil. */
  variantIds?: string[];
}

export class CreateCollectionUseCase
  implements UseCase<CreateCollectionInput, CollectionDetailView>
{
  readonly name = "collection.create";
  constructor(
    private readonly deps: {
      collections: CollectionRepository;
      media: MediaRepository;
      uow: UnitOfWork;
      ids: IdGenerator;
    },
  ) {}

  async execute(input: CreateCollectionInput, ctx: ActionContext): Promise<CollectionDetailView> {
    const slug = input.slug?.trim() || slugify(input.name);
    assertValidSlug(slug);
    if (await this.deps.collections.findBySlug(slug))
      throw new ConflictError("slug already exists");
    const coverMediaId = input.coverMediaId ?? null;
    const bannerMediaId = input.bannerMediaId ?? null;
    if (coverMediaId) await assertReadyImage(this.deps.media, coverMediaId);
    if (bannerMediaId) await assertReadyImage(this.deps.media, bannerMediaId);
    const variantIds = input.variantIds ?? [];
    await assertVariants(this.deps.collections, variantIds);

    const created = await this.deps.uow.run(async (repos) => {
      const collection = await repos.collections.create(
        {
          id: this.deps.ids.next(),
          name: input.name.trim(),
          slug,
          description: input.description?.trim() || null,
          coverMediaId,
          bannerMediaId,
          status: input.status,
        },
        ctx.actor,
      );
      await repos.collections.replaceItems(
        collection.id,
        variantIds,
        () => this.deps.ids.next(),
        ctx.actor,
      );
      return collection;
    });
    return new GetCollectionUseCase(this.deps).execute({ id: created.id });
  }
}

export interface UpdateCollectionInput extends Partial<CreateCollectionInput> {
  id: string;
}

export class UpdateCollectionUseCase
  implements UseCase<UpdateCollectionInput, CollectionDetailView>
{
  readonly name = "collection.update";
  constructor(
    private readonly deps: {
      collections: CollectionRepository;
      media: MediaRepository;
      uow: UnitOfWork;
      ids: IdGenerator;
    },
  ) {}

  async execute(input: UpdateCollectionInput, ctx: ActionContext): Promise<CollectionDetailView> {
    const existing = await this.deps.collections.findById(input.id);
    if (!existing) throw new NotFoundError("collection not found");

    const patch: Parameters<CollectionRepository["update"]>[1] = {};
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.status !== undefined) patch.status = input.status;
    if (input.description !== undefined) patch.description = input.description?.trim() || null;
    if (input.slug !== undefined && input.slug !== existing.slug) {
      assertValidSlug(input.slug);
      const owner = await this.deps.collections.findBySlug(input.slug);
      if (owner && owner.id !== existing.id) throw new ConflictError("slug already exists");
      patch.slug = input.slug;
    }
    if (input.coverMediaId !== undefined) {
      if (input.coverMediaId) await assertReadyImage(this.deps.media, input.coverMediaId);
      patch.coverMediaId = input.coverMediaId;
    }
    if (input.bannerMediaId !== undefined) {
      if (input.bannerMediaId) await assertReadyImage(this.deps.media, input.bannerMediaId);
      patch.bannerMediaId = input.bannerMediaId;
    }
    if (input.variantIds !== undefined)
      await assertVariants(this.deps.collections, input.variantIds);

    await this.deps.uow.run(async (repos) => {
      await repos.collections.update(existing.id, patch, ctx.actor);
      if (input.variantIds !== undefined) {
        await repos.collections.replaceItems(
          existing.id,
          input.variantIds,
          () => this.deps.ids.next(),
          ctx.actor,
        );
      }
    });
    return new GetCollectionUseCase(this.deps).execute({ id: existing.id });
  }
}

export class DeleteCollectionUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "collection.delete";
  constructor(private readonly deps: { collections: CollectionRepository }) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const existing = await this.deps.collections.findById(input.id);
    if (!existing) throw new NotFoundError("collection not found");
    await this.deps.collections.softDelete(existing.id, ctx.actor);
    return { id: existing.id };
  }
}
