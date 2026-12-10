import type { PublicProductDetailDto } from "@khena/shared";
import { NotFoundError } from "../../domain/shared/errors";
import type { FileStorage } from "../ports/file-storage.port";
import type { PublicCatalogQuery, PublicProductLookup } from "../ports/public-catalog.query";
import type { UseCase } from "../shared/use-case";
import { toPublicProductDetail } from "./public-catalog-mapper";

type Deps = { catalog: PublicCatalogQuery; storage: FileStorage };

/** `:key` dicari sebagai base SKU (uppercase) dulu, lalu sebagai slug. */
export async function findPublicProduct(deps: Deps, lookups: PublicProductLookup[]) {
  for (const lookup of lookups) {
    const row = await deps.catalog.getProduct(lookup);
    if (row) return row;
  }
  throw new NotFoundError("product not found");
}

export class GetPublicProductUseCase implements UseCase<{ key: string }, PublicProductDetailDto> {
  readonly name = "catalog.public_product.get";

  constructor(private readonly deps: Deps) {}

  async execute(input: { key: string }): Promise<PublicProductDetailDto> {
    const row = await findPublicProduct(this.deps, [
      { by: "baseSku", value: input.key.toUpperCase() },
      { by: "slug", value: input.key },
    ]);
    return toPublicProductDetail(row, this.deps.storage);
  }
}

export class GetPublicProductByIdUseCase
  implements UseCase<{ id: string }, PublicProductDetailDto>
{
  readonly name = "catalog.public_product.get_by_id";

  constructor(private readonly deps: Deps) {}

  async execute(input: { id: string }): Promise<PublicProductDetailDto> {
    const row = await findPublicProduct(this.deps, [{ by: "id", value: input.id }]);
    return toPublicProductDetail(row, this.deps.storage);
  }
}
