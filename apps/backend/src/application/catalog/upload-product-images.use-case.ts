import type { ProductRepository } from "../../domain/catalog/product.repository";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_UPLOAD,
} from "../../domain/catalog/product-image";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import {
  BusinessRuleError,
  NotFoundError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "../../domain/shared/errors";
import type { FileStorage } from "../ports/file-storage.port";
import type { FileTypeDetector } from "../ports/file-type-detector.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { AppLogger } from "../ports/logger.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { type ImageView, toImageView } from "./product-detail";

export interface UploadProductImagesInput {
  productId: string;
  variantId?: string | null;
  altText?: string | null;
  /** Application tidak mengenal tipe `File` milik web: controller mengubahnya jadi bytes. */
  files: { bytes: Uint8Array; originalName: string }[];
}

export class UploadProductImagesUseCase implements UseCase<UploadProductImagesInput, ImageView[]> {
  readonly name = "catalog.product_image.upload";

  constructor(
    private readonly deps: {
      products: ProductRepository;
      variants: VariantRepository;
      storage: FileStorage;
      detector: FileTypeDetector;
      ids: IdGenerator;
      uow: UnitOfWork;
      logger: AppLogger;
    },
  ) {}

  async execute(input: UploadProductImagesInput, ctx: ActionContext): Promise<ImageView[]> {
    // 1. Produk dan varian.
    const product = await this.deps.products.findById(input.productId);
    if (!product) throw new NotFoundError("product not found");
    const variantId = input.variantId ?? null;
    if (variantId) {
      const variant = await this.deps.variants.findById(variantId);
      if (!variant || variant.productId !== product.id) {
        throw new BusinessRuleError("variant does not belong to product");
      }
    }

    // 2–3. Validasi SEMUA file (jumlah, ukuran, tipe dari isi) sebelum ada yang di-upload.
    if (input.files.length < 1) throw new BusinessRuleError("no files uploaded");
    if (input.files.length > MAX_IMAGES_PER_UPLOAD) {
      throw new BusinessRuleError(`at most ${MAX_IMAGES_PER_UPLOAD} files per upload`);
    }
    if (input.files.some((file) => file.bytes.byteLength > MAX_IMAGE_BYTES)) {
      throw new PayloadTooLargeError("file too large");
    }
    const detected: { bytes: Uint8Array; mime: string; ext: string }[] = [];
    for (const file of input.files) {
      const type = await this.deps.detector.detect(file.bytes);
      if (!type || !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(type.mime)) {
        throw new UnsupportedMediaTypeError("unsupported file type");
      }
      detected.push({ bytes: file.bytes, mime: type.mime, ext: type.ext });
    }

    // 4. Upload ke storage. Nama objek dari id (UUID v7), bukan dari nama file asli.
    const uploaded: { key: string; file: (typeof detected)[number] }[] = [];
    try {
      for (const file of detected) {
        const key = `products/${product.id}/${this.deps.ids.next()}.${file.ext}`;
        await this.deps.storage.put(key, file.bytes, file.mime);
        uploaded.push({ key, file });
      }

      // 5. Satu transaksi untuk semua baris.
      const created = await this.deps.uow.run(async (repos) => {
        const start = (await repos.productImages.maxSortOrder(product.id)) + 1;
        return repos.productImages.createMany(
          uploaded.map(({ key, file }, index) => ({
            id: this.deps.ids.next(),
            productId: product.id,
            variantId,
            objectKey: key,
            mimeType: file.mime,
            sizeBytes: file.bytes.byteLength,
            altText: input.altText ?? null,
            sortOrder: start + index,
          })),
          ctx.actor,
        );
      });
      return created.map((image) => toImageView(image, this.deps.storage));
    } catch (error) {
      // 6. Gagal: hapus objek yang sudah ter-upload (best effort) lalu lempar error aslinya.
      for (const { key } of uploaded) {
        try {
          await this.deps.storage.delete(key);
        } catch (cleanupError) {
          this.deps.logger.warn(
            { type: "cleanup", requestId: ctx.requestId, key, err: cleanupError },
            "failed to delete uploaded object after rollback",
          );
        }
      }
      throw error;
    }
  }
}
