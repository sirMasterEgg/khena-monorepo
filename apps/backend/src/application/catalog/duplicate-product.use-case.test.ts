import { describe, expect, it } from "bun:test";
import { productInput, setupCatalog } from "../../../tests/helpers/catalog-setup";
import { adminCtx } from "../../../tests/helpers/contexts";
import { addMedia } from "../../../tests/helpers/media-fixtures";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";

/** Sumber lengkap: dua varian berawalan SOFA01, gambar varian dan umum, showcase, care, collection. */
async function createSource() {
  const s = setupCatalog();
  s.store.careInstructions.push({ id: "care-1", instruction: "Wipe gently", sortOrder: 1 });
  for (const id of ["m-var", "m-show", "m-dim", "m-box"]) addMedia(s.access.mediaStore, id);
  const collection = await s.access.collections.create(
    {
      id: "col-1",
      name: "Signature",
      slug: "signature",
      description: null,
      coverMediaId: null,
      bannerMediaId: null,
      status: "published",
    },
    { kind: "system" },
  );
  const source = await s.createProduct.execute(
    productInput(s, {
      baseSku: "SOFA01",
      materials: "Oak",
      weightGrams: undefined,
      minStockAlert: 3,
      productDimension: { widthCm: 200, depthCm: 90, weightGrams: 40_000, mediaId: "m-dim" },
      boxDimension: { heightCm: 70, weightGrams: 45_000, mediaId: "m-box" },
      careInstructionIds: ["care-1"],
      mediaIds: ["m-show"],
      collectionId: collection.id,
      variants: [
        {
          sku: "SOFA01-GRY",
          colorId: s.black.id,
          price: 4_500_000,
          discountPercent: 10,
          capitalPrice: 2_000_000,
          marketplacePrice: 4_800_000,
          visibility: "visible",
          initialStock: 5,
          imageMediaIds: ["m-var"],
        },
        { sku: "SOFA01-WHT", price: 4_000_000, visibility: "hidden" },
      ],
    }),
    adminCtx("a-1"),
  );
  s.repos.productImages.seed({ productId: source.product.id, sortOrder: 7, altText: "Umum" });
  return { ...s, source: await s.getProduct.execute({ id: source.product.id }), collection };
}

const duplicate = (sourceId: string, name = "Sofa Alpha", baseSku = "sofa02") => ({
  sourceId,
  name,
  baseSku,
});

describe("DuplicateProductUseCase", () => {
  it("menyalin produk sebagai draft dengan SKU baru, slug berakhiran, dan stok 0", async () => {
    const s = await createSource();
    const stored = s.store.movements.length;
    const copy = await s.duplicateProduct.execute(
      duplicate(s.source.product.id, "  Sofa Alpha  "),
      adminCtx("a-2"),
    );

    const {
      id: _id,
      slug,
      baseSku,
      status,
      createdAt: _createdAt,
      createdBy,
      updatedAt: _updatedAt,
      updatedBy,
      ...copied
    } = copy.product;
    expect(s.source.product).toMatchObject(copied);
    expect([slug, baseSku, status]).toEqual(["sofa-alpha-2", "SOFA02", "draft"]);
    expect([createdBy, updatedBy]).toEqual(["admin:a-2", "admin:a-2"]);
    expect(copy.variants.map((v) => v.sku)).toEqual(["SOFA02-GRY", "SOFA02-WHT"]);
    expect(copy.variants[0]).toMatchObject({
      colorId: s.black.id,
      price: 4_500_000,
      discountPercent: 10,
      compareAtPrice: 5_000_000,
      capitalPrice: 2_000_000,
      marketplacePrice: 4_800_000,
      visibility: "visible",
      createdBy: "admin:a-2",
    });
    expect(copy.variants[1]?.visibility).toBe("hidden");
    expect(copy.variants.map((v) => v.stock)).toEqual([0, 0]);
    expect(s.store.movements).toHaveLength(stored);
    expect(copy.showcase.map((m) => m.id)).toEqual(["m-show"]);
    expect(copy.careInstructions.map((c) => c.id)).toEqual(["care-1"]);

    const items = await s.access.collections.listItems(s.collection.id);
    const copyIds = copy.variants.map((v) => v.id);
    expect(items.filter((item) => copyIds.includes(item.variantId))).toHaveLength(0);
  });

  it("gambar disalin ke varian baru memakai objek yang sama, dan hapusnya tidak memengaruhi asli", async () => {
    const s = await createSource();
    const files = s.storage.objects.size;
    const copy = await s.duplicateProduct.execute(duplicate(s.source.product.id), adminCtx("a-2"));

    expect(s.storage.objects.size).toBe(files);
    expect(copy.images.map((i) => [i.url, i.altText, i.mediaId, i.sortOrder])).toEqual(
      s.source.images.map((i) => [i.url, i.altText, i.mediaId, i.sortOrder]),
    );
    const variantImage = copy.images.find((i) => i.mediaId === "m-var");
    expect(variantImage?.variantId).toBe(copy.variants[0]?.id as string);
    expect(copy.images.find((i) => i.altText === "Umum")?.variantId).toBeNull();

    await s.deleteImage.execute({ id: variantImage?.id as string }, adminCtx("a-2"));
    const original = await s.getProduct.execute({ id: s.source.product.id });
    expect(original.images.map((i) => i.id)).toEqual(s.source.images.map((i) => i.id));
  });

  it("tidak menyalin varian terhapus beserta gambarnya", async () => {
    const s = await createSource();
    const [first] = s.source.variants;
    await s.repos.variants.softDelete(first?.id as string, { kind: "system" });
    const copy = await s.duplicateProduct.execute(duplicate(s.source.product.id), adminCtx());
    expect(copy.variants.map((v) => v.sku)).toEqual(["SOFA02-WHT"]);
    expect(copy.images.map((i) => i.altText)).toEqual(["Umum"]);
  });

  it("menolak sumber yang tidak ada atau sudah dihapus", async () => {
    const s = await createSource();
    await expect(s.duplicateProduct.execute(duplicate("nope"), adminCtx())).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await s.repos.products.softDelete(s.source.product.id, { kind: "system" });
    await expect(
      s.duplicateProduct.execute(duplicate(s.source.product.id), adminCtx()),
    ).rejects.toThrow("product not found");
  });

  it("menolak nama, base SKU, atau SKU varian yang tidak valid tanpa menulis apa pun", async () => {
    const s = await createSource();
    const id = s.source.product.id;
    for (const input of [
      duplicate(id, "   "),
      duplicate(id, "x".repeat(201)),
      duplicate(id, "!!!"),
      duplicate(id, "Sofa", "SOFA 02"),
      duplicate(id, "Sofa", "X".repeat(41)),
    ]) {
      await expect(s.duplicateProduct.execute(input, adminCtx())).rejects.toBeInstanceOf(
        BusinessRuleError,
      );
    }
    s.repos.variants.seed({ productId: id, sku: "LAMA-1" });
    await expect(s.duplicateProduct.execute(duplicate(id), adminCtx())).rejects.toThrow(
      "variant sku LAMA-1 does not start with the base sku",
    );
    expect(s.store.products).toHaveLength(1);
  });

  it("menolak base SKU dan SKU varian yang sudah dipakai", async () => {
    const s = await createSource();
    await expect(
      s.duplicateProduct.execute(duplicate(s.source.product.id, "Lain", "sofa01"), adminCtx()),
    ).rejects.toThrow("base sku already exists");

    s.repos.variants.seed({ productId: "lain", sku: "SOFA02-WHT" });
    await expect(
      s.duplicateProduct.execute(duplicate(s.source.product.id), adminCtx()),
    ).rejects.toThrow("sku already exists");
    expect(s.store.products).toHaveLength(1);
  });

  it("menolak kalau semua slug sampai akhiran -50 sudah dipakai", async () => {
    const s = await createSource();
    for (let attempt = 2; attempt <= 50; attempt++) {
      s.repos.products.seed({
        categoryId: s.sofa.id,
        name: `Dipakai ${attempt}`,
        slug: `sofa-alpha-${attempt}`,
      });
    }
    const error = s.duplicateProduct.execute(duplicate(s.source.product.id), adminCtx());
    await expect(error).rejects.toBeInstanceOf(ConflictError);
    await expect(error).rejects.toThrow("slug already exists");
  });
});
