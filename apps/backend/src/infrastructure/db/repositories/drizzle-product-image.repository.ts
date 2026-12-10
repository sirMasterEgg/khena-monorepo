import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { ProductImage } from "../../../domain/catalog/product-image";
import type {
  NewProductImage,
  ProductImagePatch,
  ProductImageRepository,
} from "../../../domain/catalog/product-image.repository";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { notDeleted } from "../query-helpers";
import { productImages } from "../schema";

type ImageRow = typeof productImages.$inferSelect;

function toImage(row: ImageRow): ProductImage {
  return {
    id: row.id,
    productId: row.productId,
    variantId: row.variantId,
    mediaId: row.mediaId,
    objectKey: row.objectKey,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    altText: row.altText,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

export class DrizzleProductImageRepository implements ProductImageRepository {
  constructor(private readonly db: DbExecutor) {}

  async listByProduct(productId: string) {
    const rows = await this.db
      .select()
      .from(productImages)
      .where(and(eq(productImages.productId, productId), notDeleted(productImages)))
      .orderBy(asc(productImages.sortOrder), asc(productImages.createdAt), asc(productImages.id));
    return rows.map(toImage);
  }

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(productImages)
      .where(and(eq(productImages.id, id), notDeleted(productImages)))
      .limit(1);
    return row ? toImage(row) : null;
  }

  async createMany(data: NewProductImage[], actor: Actor) {
    if (data.length === 0) return [];
    const audit = auditInsert(actor);
    const rows = await this.db
      .insert(productImages)
      .values(data.map((image) => ({ ...image, ...audit })))
      .returning();
    return rows.map(toImage);
  }

  async update(id: string, patch: ProductImagePatch, actor: Actor) {
    const [row] = await this.db
      .update(productImages)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(productImages.id, id), notDeleted(productImages)))
      .returning();
    if (!row) throw new NotFoundError("image not found");
    return toImage(row);
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(productImages)
      .set(auditDelete(actor))
      .where(and(eq(productImages.id, id), notDeleted(productImages)));
  }

  async softDeleteByProduct(productId: string, actor: Actor) {
    await this.db
      .update(productImages)
      .set(auditDelete(actor))
      .where(and(eq(productImages.productId, productId), notDeleted(productImages)));
  }

  async softDeleteMediaImages(productId: string, variantId: string | null, actor: Actor) {
    await this.db
      .update(productImages)
      .set(auditDelete(actor))
      .where(
        and(
          eq(productImages.productId, productId),
          variantId === null
            ? isNull(productImages.variantId)
            : eq(productImages.variantId, variantId),
          sql`${productImages.mediaId} is not null`,
          notDeleted(productImages),
        ),
      );
  }

  async maxSortOrder(productId: string) {
    const [row] = await this.db
      .select({ max: sql<number>`coalesce(max(${productImages.sortOrder}), -1)`.mapWith(Number) })
      .from(productImages)
      .where(and(eq(productImages.productId, productId), notDeleted(productImages)));
    return row?.max ?? -1;
  }
}
