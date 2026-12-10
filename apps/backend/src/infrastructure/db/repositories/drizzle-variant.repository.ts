import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { Variant, VariantWithColor } from "../../../domain/catalog/variant";
import type {
  NewVariant,
  PurchasableVariant,
  VariantPatch,
  VariantRepository,
} from "../../../domain/catalog/variant.repository";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { notDeleted } from "../query-helpers";
import { categories, colors, products, productVariants } from "../schema";

type VariantRow = typeof productVariants.$inferSelect;

function toVariant(row: VariantRow): Variant {
  return {
    id: row.id,
    productId: row.productId,
    sku: row.sku,
    colorId: row.colorId,
    price: row.price,
    compareAtPrice: row.compareAtPrice,
    discountPercent: row.discountPercent,
    capitalPrice: row.capitalPrice,
    marketplacePrice: row.marketplacePrice,
    visibility: row.visibility,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

export class DrizzleVariantRepository implements VariantRepository {
  constructor(private readonly db: DbExecutor) {}

  private selectWithColor() {
    return this.db
      .select({
        variant: productVariants,
        color: { id: colors.id, name: colors.name, hexCode: colors.hexCode },
      })
      .from(productVariants)
      .leftJoin(colors, eq(productVariants.colorId, colors.id));
  }

  private withColor(row: {
    variant: VariantRow;
    color: { id: string; name: string; hexCode: string } | null;
  }): VariantWithColor {
    return { ...toVariant(row.variant), color: row.color };
  }

  async listByProduct(productId: string) {
    const rows = await this.selectWithColor()
      .where(and(eq(productVariants.productId, productId), notDeleted(productVariants)))
      .orderBy(asc(productVariants.sortOrder), asc(productVariants.sku));
    return rows.map((row) => this.withColor(row));
  }

  async findById(id: string) {
    const [row] = await this.selectWithColor()
      .where(and(eq(productVariants.id, id), notDeleted(productVariants)))
      .limit(1);
    return row ? this.withColor(row) : null;
  }

  async findBySkus(skus: string[]) {
    if (skus.length === 0) return [];
    const rows = await this.db
      .select()
      .from(productVariants)
      .where(and(inArray(productVariants.sku, skus), notDeleted(productVariants)));
    return rows.map(toVariant);
  }

  async findActiveByIds(ids: string[]) {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select({ variant: productVariants })
      .from(productVariants)
      .innerJoin(products, and(eq(products.id, productVariants.productId), notDeleted(products)))
      .where(and(inArray(productVariants.id, ids), notDeleted(productVariants)));
    return rows.map((row) => toVariant(row.variant));
  }

  findPurchasableBySkus(skus: string[]): Promise<PurchasableVariant[]> {
    return this.findBySkusWith(skus, true);
  }

  findSellableBySkus(skus: string[]): Promise<PurchasableVariant[]> {
    return this.findBySkusWith(skus, false);
  }

  private async findBySkusWith(
    skus: string[],
    visibleOnly: boolean,
  ): Promise<PurchasableVariant[]> {
    if (skus.length === 0) return [];
    const rows = await this.db
      .select({
        variantId: productVariants.id,
        productId: products.id,
        categoryId: products.categoryId,
        sku: productVariants.sku,
        productName: products.name,
        colorName: colors.name,
        price: productVariants.price,
        capitalPrice: productVariants.capitalPrice,
        weightGrams: sql<number>`coalesce(${products.boxWeightGrams}, ${products.weightGrams})`,
      })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(colors, eq(productVariants.colorId, colors.id))
      .where(
        and(
          inArray(productVariants.sku, skus),
          visibleOnly ? eq(productVariants.visibility, "visible") : undefined,
          notDeleted(productVariants),
          visibleOnly ? eq(products.status, "published") : undefined,
          notDeleted(products),
          notDeleted(categories),
        ),
      );
    return rows;
  }

  async createMany(data: NewVariant[], actor: Actor) {
    if (data.length === 0) return [];
    const audit = auditInsert(actor);
    const rows = await this.db
      .insert(productVariants)
      .values(data.map((variant) => ({ ...variant, ...audit })))
      .returning();
    return rows.map(toVariant);
  }

  async update(id: string, patch: VariantPatch, actor: Actor) {
    const [row] = await this.db
      .update(productVariants)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(productVariants.id, id), notDeleted(productVariants)))
      .returning();
    if (!row) throw new NotFoundError("variant not found");
    return toVariant(row);
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(productVariants)
      .set(auditDelete(actor))
      .where(and(eq(productVariants.id, id), notDeleted(productVariants)));
  }

  async softDeleteByProduct(productId: string, actor: Actor) {
    await this.db
      .update(productVariants)
      .set(auditDelete(actor))
      .where(and(eq(productVariants.productId, productId), notDeleted(productVariants)));
  }

  async lockForUpdate(ids: string[]) {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(productVariants)
      .where(and(inArray(productVariants.id, ids), notDeleted(productVariants)))
      .orderBy(asc(productVariants.id))
      .for("update");
    return rows.map(toVariant);
  }
}
