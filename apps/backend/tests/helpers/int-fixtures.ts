import type { ProductStatus, VariantVisibility } from "@khena/shared";
import type { createIntegrationContext } from "./int-context";
import { unique } from "./int-context";

type Ctx = ReturnType<typeof createIntegrationContext>;

/** Room type unik untuk fixture kategori. */
export async function createRoomTypeFixture(ctx: Ctx) {
  const tag = unique();
  return ctx.repos.roomTypes.create(
    { id: Bun.randomUUIDv7(), name: `Ruang ${tag}`, slug: `ruang-${tag}`, sortOrder: 0 },
    ctx.actor,
  );
}

/** Kategori + produk + varian langsung lewat repository (tanpa use case). */
export async function createProductFixture(
  ctx: Ctx,
  options: {
    status?: ProductStatus;
    categoryStatus?: "draft" | "published";
    variants?: {
      price: number;
      compareAtPrice?: number | null;
      visibility?: VariantVisibility;
      sortOrder?: number;
    }[];
  } = {},
) {
  const tag = unique();
  const roomType = await createRoomTypeFixture(ctx);
  const category = await ctx.repos.categories.create(
    {
      id: Bun.randomUUIDv7(),
      roomTypeId: roomType.id,
      name: `Kat ${tag}`,
      slug: `kat-${tag}`,
      status: options.categoryStatus ?? "published",
      sortOrder: 0,
    },
    ctx.actor,
  );
  const product = await ctx.repos.products.create(
    {
      id: Bun.randomUUIDv7(),
      categoryId: category.id,
      name: `Produk ${tag}`,
      slug: `produk-${tag}`,
      baseSku: `P${tag.toUpperCase()}`,
      description: "Deskripsi",
      materials: null,
      status: options.status ?? "published",
      weightGrams: 1000,
      lengthCm: null,
      widthCm: null,
      heightCm: null,
      minStockAlert: 0,
    },
    ctx.actor,
  );
  const variants = await ctx.repos.variants.createMany(
    (options.variants ?? [{ price: 100_000 }]).map((variant, index) => ({
      id: Bun.randomUUIDv7(),
      productId: product.id,
      sku: `P${tag.toUpperCase()}-V${index}`,
      colorId: null,
      price: variant.price,
      compareAtPrice: variant.compareAtPrice ?? null,
      visibility: variant.visibility ?? ("visible" as const),
      sortOrder: variant.sortOrder ?? index,
    })),
    ctx.actor,
  );
  return { tag, category, product, variants };
}
