import type { PublicProductDetailDto } from "@khena/shared";
import { NotFoundError } from "../../domain/shared/errors";
import type { FileStorage } from "../ports/file-storage.port";
import type { PublicCatalogQuery } from "../ports/public-catalog.query";
import type { UseCase } from "../shared/use-case";

export class GetPublicProductUseCase implements UseCase<{ slug: string }, PublicProductDetailDto> {
  readonly name = "catalog.public_product.get";

  constructor(private readonly deps: { catalog: PublicCatalogQuery; storage: FileStorage }) {}

  async execute(input: { slug: string }): Promise<PublicProductDetailDto> {
    const row = await this.deps.catalog.getProductBySlug(input.slug);
    if (!row) throw new NotFoundError("product not found");
    const toImage = (image: { objectKey: string; altText: string | null }) => ({
      url: this.deps.storage.publicUrl(image.objectKey),
      altText: image.altText,
    });
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      materials: row.materials,
      category: row.category,
      dimensions: {
        weightGrams: row.weightGrams,
        lengthCm: row.lengthCm,
        widthCm: row.widthCm,
        heightCm: row.heightCm,
      },
      // Gambar umum di level produk; gambar berkaitan varian masuk ke varian masing-masing.
      images: row.images.filter((image) => image.variantId === null).map(toImage),
      variants: row.variants.map((variant) => ({
        id: variant.id,
        sku: variant.sku,
        color: variant.color,
        price: variant.price,
        compareAtPrice: variant.compareAtPrice,
        stock: variant.stock,
        images: row.images.filter((image) => image.variantId === variant.id).map(toImage),
      })),
    };
  }
}
