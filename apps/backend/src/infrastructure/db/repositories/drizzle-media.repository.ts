import { and, desc, eq, ilike, inArray, isNull, or } from "drizzle-orm";
import type { MediaFile } from "../../../domain/media/media";
import { ROOT_PATH } from "../../../domain/media/media";
import type {
  MediaListQuery,
  MediaRepository,
  NewMediaFile,
} from "../../../domain/media/media.repository";
import type { Actor } from "../../../domain/shared/actor";
import { NotFoundError } from "../../../domain/shared/errors";
import { offsetOf, type Paginated } from "../../../domain/shared/pagination";
import { auditDelete, auditInsert, auditUpdate } from "../audit";
import type { DbExecutor } from "../executor";
import { countAll, escapeLike, notDeleted } from "../query-helpers";
import {
  collections,
  colors,
  folders,
  media,
  productImages,
  productMedia,
  products,
} from "../schema";

type Row = typeof media.$inferSelect;

function toMedia(row: Row, folderPath: string | null): MediaFile {
  return {
    id: row.id,
    folderId: row.folderId,
    folderPath: folderPath ?? ROOT_PATH,
    name: row.name,
    originalName: row.originalName,
    type: row.type,
    mimeType: row.mimeType,
    extension: row.extension,
    sizeBytes: row.sizeBytes,
    objectKey: row.objectKey,
    width: row.width,
    height: row.height,
    altText: row.altText,
    status: row.status,
    uploadId: row.uploadId,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

export class DrizzleMediaRepository implements MediaRepository {
  constructor(private readonly db: DbExecutor) {}

  async findById(id: string) {
    const [row] = await this.db
      .select({ media, folderPath: folders.path })
      .from(media)
      .leftJoin(folders, eq(media.folderId, folders.id))
      .where(and(eq(media.id, id), notDeleted(media)))
      .limit(1);
    return row ? toMedia(row.media, row.folderPath) : null;
  }

  async findByObjectKeys(keys: string[]) {
    if (keys.length === 0) return [];
    const rows = await this.db
      .select({ media, folderPath: folders.path })
      .from(media)
      .leftJoin(folders, eq(media.folderId, folders.id))
      .where(and(inArray(media.objectKey, keys), notDeleted(media)));
    return rows.map((row) => toMedia(row.media, row.folderPath));
  }

  async list(query: MediaListQuery): Promise<Paginated<MediaFile>> {
    const where = and(
      notDeleted(media),
      eq(media.status, "ready"),
      query.folderId === null ? isNull(media.folderId) : eq(media.folderId, query.folderId),
      query.type ? eq(media.type, query.type) : undefined,
      query.search ? ilike(media.name, `%${escapeLike(query.search)}%`) : undefined,
    );
    const [rows, [counted]] = await Promise.all([
      this.db
        .select({ media, folderPath: folders.path })
        .from(media)
        .leftJoin(folders, eq(media.folderId, folders.id))
        .where(where)
        .orderBy(desc(media.createdAt), desc(media.id))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(media).where(where),
    ]);
    return {
      items: rows.map((row) => toMedia(row.media, row.folderPath)),
      total: counted?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(data: NewMediaFile, actor: Actor) {
    await this.db.insert(media).values({ ...data, ...auditInsert(actor) });
    const created = await this.findById(data.id);
    if (!created) throw new Error("insert media returned no row");
    return created;
  }

  async update(
    id: string,
    patch: Parameters<MediaRepository["update"]>[1],
    actor: Actor,
  ): Promise<MediaFile> {
    const [row] = await this.db
      .update(media)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(media.id, id), notDeleted(media)))
      .returning({ id: media.id });
    if (!row) throw new NotFoundError("media not found");
    const updated = await this.findById(id);
    if (!updated) throw new NotFoundError("media not found");
    return updated;
  }

  async softDelete(id: string, actor: Actor) {
    await this.db
      .update(media)
      .set(auditDelete(actor))
      .where(and(eq(media.id, id), notDeleted(media)));
  }

  async softDeleteInFolders(folderIds: string[], actor: Actor) {
    if (folderIds.length === 0) return;
    await this.db
      .update(media)
      .set(auditDelete(actor))
      .where(and(inArray(media.folderId, folderIds), notDeleted(media)));
  }

  /** Rujukan: swatch warna, cover/banner collection, dimensi, showcase, dan gambar produk/varian. */
  async isInUse(id: string) {
    const [swatch] = await this.db
      .select({ total: countAll })
      .from(colors)
      .where(and(eq(colors.swatchMediaId, id), notDeleted(colors)));
    if ((swatch?.total ?? 0) > 0) return true;
    const [cover] = await this.db
      .select({ total: countAll })
      .from(collections)
      .where(
        and(
          or(eq(collections.coverMediaId, id), eq(collections.bannerMediaId, id)),
          notDeleted(collections),
        ),
      );
    if ((cover?.total ?? 0) > 0) return true;
    const [product] = await this.db
      .select({ total: countAll })
      .from(products)
      .where(
        and(
          or(eq(products.productDimensionMediaId, id), eq(products.boxDimensionMediaId, id)),
          notDeleted(products),
        ),
      );
    if ((product?.total ?? 0) > 0) return true;
    const [showcase] = await this.db
      .select({ total: countAll })
      .from(productMedia)
      .where(and(eq(productMedia.mediaId, id), notDeleted(productMedia)));
    if ((showcase?.total ?? 0) > 0) return true;
    const [image] = await this.db
      .select({ total: countAll })
      .from(productImages)
      .where(and(eq(productImages.mediaId, id), notDeleted(productImages)));
    return (image?.total ?? 0) > 0;
  }
}
