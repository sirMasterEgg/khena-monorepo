import type {
  CreateDiscountRequest,
  DiscountDisplayStatus,
  UpdateDiscountRequest,
} from "@khena/shared";
import {
  assertTargetShape,
  type Discount,
  isEntityTarget,
  normalizeDiscountCode,
  resolveDiscountStatus,
  validateDiscountRules,
} from "../../domain/discount/discount";
import type {
  DiscountPatch,
  DiscountRepository,
  DiscountStats,
  DiscountWithUsed,
} from "../../domain/discount/discount.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import type { Clock } from "../ports/clock.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

/** Diskon dengan status turunan (scheduled/expired dihitung dari tanggal saat dibaca). */
export type DiscountListItem = DiscountWithUsed & { displayStatus: DiscountDisplayStatus };
export type DiscountView = DiscountListItem & { targetName: string | null };

async function toView(
  discounts: DiscountRepository,
  discount: Discount,
  now: Date,
): Promise<DiscountView> {
  const targetName = isEntityTarget(discount.appliesToType)
    ? await discounts.findTargetName(discount.appliesToType, discount.appliesToId ?? "")
    : null;
  return {
    ...discount,
    used: await discounts.countUsage(discount.id),
    displayStatus: resolveDiscountStatus(discount, now),
    targetName,
  };
}

/** Sasaran entitas harus ada; sasaran scope tidak boleh punya applies_to_id. */
async function assertTarget(
  discounts: DiscountRepository,
  type: Discount["appliesToType"],
  id: string | null | undefined,
): Promise<string | null> {
  assertTargetShape(type, id);
  if (!isEntityTarget(type)) return null;
  if ((await discounts.findTargetName(type, id ?? "")) === null) {
    throw new NotFoundError(`${type} not found`);
  }
  return id ?? null;
}

export class CreateDiscountUseCase implements UseCase<CreateDiscountRequest, DiscountView> {
  readonly name = "discount.discount.create";
  constructor(
    private readonly deps: { discounts: DiscountRepository; ids: IdGenerator; clock: Clock },
  ) {}

  async execute(input: CreateDiscountRequest, ctx: ActionContext): Promise<DiscountView> {
    const { discounts } = this.deps;
    const code = normalizeDiscountCode(input.code);
    if (await discounts.findByCode(code)) throw new ConflictError("discount code already exists");

    const startDate = new Date(input.startDate);
    const endDate = new Date(input.endDate);
    const discountValue = validateDiscountRules({
      discountType: input.discountType,
      discountValue: input.discountValue,
      startDate,
      endDate,
    });
    const appliesToId = await assertTarget(discounts, input.appliesToType, input.appliesToId);

    const created = await discounts.create(
      {
        id: this.deps.ids.next(),
        code,
        startDate,
        endDate,
        usageLimit: input.usageLimit ?? null,
        status: input.status,
        discountType: input.discountType,
        discountValue,
        appliesToType: input.appliesToType,
        appliesToId,
      },
      ctx.actor,
    );
    return toView(discounts, created, this.deps.clock.now());
  }
}

export interface ListDiscountsInput extends PageQuery {
  search?: string;
  status?: DiscountDisplayStatus;
}

export class ListDiscountsUseCase
  implements UseCase<ListDiscountsInput, Paginated<DiscountListItem>>
{
  readonly name = "discount.discount.list";
  constructor(private readonly deps: { discounts: DiscountRepository; clock: Clock }) {}

  async execute(input: ListDiscountsInput): Promise<Paginated<DiscountListItem>> {
    const now = this.deps.clock.now();
    const result = await this.deps.discounts.list({
      page: input.page,
      limit: input.limit,
      search: input.search?.trim() || undefined,
      status: input.status,
      now,
    });
    return {
      ...result,
      items: result.items.map((d) => ({ ...d, displayStatus: resolveDiscountStatus(d, now) })),
    };
  }
}

export class GetDiscountUseCase implements UseCase<{ id: string }, DiscountView> {
  readonly name = "discount.discount.get";
  constructor(private readonly deps: { discounts: DiscountRepository; clock: Clock }) {}

  async execute(input: { id: string }): Promise<DiscountView> {
    const discount = await this.deps.discounts.findById(input.id);
    if (!discount) throw new NotFoundError("discount not found");
    return toView(this.deps.discounts, discount, this.deps.clock.now());
  }
}

export class UpdateDiscountUseCase
  implements UseCase<UpdateDiscountRequest & { id: string }, DiscountView>
{
  readonly name = "discount.discount.update";
  constructor(private readonly deps: { discounts: DiscountRepository; clock: Clock }) {}

  async execute(input: UpdateDiscountRequest & { id: string }, ctx: ActionContext) {
    const { discounts } = this.deps;
    const existing = await discounts.findById(input.id);
    if (!existing) throw new NotFoundError("discount not found");

    const patch: DiscountPatch = {};
    if (input.code !== undefined) {
      const code = normalizeDiscountCode(input.code);
      if (await discounts.findByCode(code, existing.id)) {
        throw new ConflictError("discount code already exists");
      }
      patch.code = code;
    }

    // Aturan dicek terhadap nilai hasil merge (field yang tidak dikirim memakai nilai lama).
    const merged = {
      discountType: input.discountType ?? existing.discountType,
      discountValue: input.discountValue ?? existing.discountValue,
      startDate: input.startDate ? new Date(input.startDate) : existing.startDate,
      endDate: input.endDate ? new Date(input.endDate) : existing.endDate,
      appliesToType: input.appliesToType ?? existing.appliesToType,
      appliesToId: input.appliesToId !== undefined ? input.appliesToId : existing.appliesToId,
    };
    const discountValue = validateDiscountRules(merged);

    if (input.discountType !== undefined) patch.discountType = input.discountType;
    if (input.discountValue !== undefined || input.discountType !== undefined) {
      patch.discountValue = discountValue;
    }
    if (input.startDate !== undefined) patch.startDate = merged.startDate;
    if (input.endDate !== undefined) patch.endDate = merged.endDate;
    if (input.usageLimit !== undefined) patch.usageLimit = input.usageLimit;
    if (input.status !== undefined) patch.status = input.status;
    if (input.appliesToType !== undefined || input.appliesToId !== undefined) {
      patch.appliesToType = merged.appliesToType;
      patch.appliesToId = await assertTarget(discounts, merged.appliesToType, merged.appliesToId);
    }

    const updated =
      Object.keys(patch).length > 0
        ? await discounts.update(existing.id, patch, ctx.actor)
        : existing;
    return toView(discounts, updated, this.deps.clock.now());
  }
}

export class DeleteDiscountUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "discount.discount.delete";
  constructor(private readonly deps: { discounts: DiscountRepository }) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const existing = await this.deps.discounts.findById(input.id);
    if (!existing) throw new NotFoundError("discount not found");
    await this.deps.discounts.softDelete(existing.id, ctx.actor);
    return { id: existing.id };
  }
}

export class DiscountStatsUseCase implements UseCase<undefined, DiscountStats> {
  readonly name = "discount.discount.stats";
  constructor(private readonly deps: { discounts: DiscountRepository; clock: Clock }) {}

  execute(): Promise<DiscountStats> {
    return this.deps.discounts.stats(this.deps.clock.now());
  }
}
