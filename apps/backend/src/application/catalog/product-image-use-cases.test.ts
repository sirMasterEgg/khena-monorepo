import { describe, expect, it } from "bun:test";
import {
  type CatalogSetup,
  productInput,
  setupCatalog,
} from "../../../tests/helpers/catalog-setup";
import { adminCtx } from "../../../tests/helpers/contexts";
import {
  BusinessRuleError,
  NotFoundError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "../../domain/shared/errors";

const JPEG = Uint8Array.from([0xff, 1, 2, 3]);
const PNG = Uint8Array.from([0x89, 1, 2, 3]);
const WEBP = Uint8Array.from([0x52, 1, 2, 3]);
const PDF = Uint8Array.from([0x25, 1, 2, 3]);

async function setup() {
  const s = setupCatalog();
  const detail = await s.createProduct.execute(productInput(s), adminCtx("a-1"));
  return { s, product: detail.product, blk: detail.variants[0] };
}

function file(bytes: Uint8Array, name = "foto.jpg") {
  return { bytes, originalName: name };
}

describe("UploadProductImagesUseCase", () => {
  it("meng-upload ke storage dengan key berbasis id dan content-type dari isi file, lalu menyimpan baris dengan actor", async () => {
    const { s, product } = await setup();
    const images = await s.uploadImages.execute(
      {
        productId: product.id,
        altText: "Sofa depan",
        files: [file(JPEG, "ATAS NAMA.png"), file(PNG, "x.jpg")],
      },
      adminCtx("a-2"),
    );
    expect(images).toHaveLength(2);
    expect(images.map((i) => i.sortOrder)).toEqual([0, 1]);
    expect(images[0]?.url).toMatch(
      new RegExp(`^http://storage\\.test/products/${product.id}/id-\\d+\\.jpg$`),
    );
    expect(images[1]?.url).toMatch(/\.png$/);
    expect(images.every((i) => i.altText === "Sofa depan" && i.variantId === null)).toBe(true);
    expect([...s.storage.objects.values()].map((o) => o.contentType)).toEqual([
      "image/jpeg",
      "image/png",
    ]);
    expect(s.store.images.map((i) => [i.mimeType, i.sizeBytes, i.createdBy])).toEqual([
      ["image/jpeg", 4, "admin:a-2"],
      ["image/png", 4, "admin:a-2"],
    ]);
    // Nama file asli tidak dipakai di key.
    expect([...s.storage.objects.keys()].some((k) => k.includes("ATAS"))).toBe(false);
  });

  it("melanjutkan sortOrder dari maksimum yang ada dan menerima webp", async () => {
    const { s, product } = await setup();
    s.repos.productImages.seed({ productId: product.id, sortOrder: 7 });
    const [image] = await s.uploadImages.execute(
      { productId: product.id, files: [file(WEBP)] },
      adminCtx(),
    );
    expect(image?.sortOrder).toBe(8);
    expect(image?.url).toMatch(/\.webp$/);
  });

  it("mengaitkan gambar dengan varian milik produk yang sama", async () => {
    const { s, product, blk } = await setup();
    const [image] = await s.uploadImages.execute(
      { productId: product.id, variantId: blk?.id, files: [file(PNG)] },
      adminCtx(),
    );
    expect(image?.variantId).toBe(blk?.id ?? "");
  });

  it("menolak varian milik produk lain atau varian yang tidak ada", async () => {
    const { s, product } = await setup();
    const other = s.repos.products.seed({ categoryId: s.sofa.id, name: "Lain", baseSku: "LAIN" });
    const foreign = s.repos.variants.seed({ productId: other.id, sku: "LAIN-A" });
    for (const variantId of [foreign.id, "nope"]) {
      const error = await s.uploadImages
        .execute({ productId: product.id, variantId, files: [file(PNG)] }, adminCtx())
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(BusinessRuleError);
      expect((error as Error).message).toBe("variant does not belong to product");
    }
    expect(s.storage.objects.size).toBe(0);
  });

  it("menolak produk yang tidak ada", async () => {
    const { s } = await setup();
    await expect(
      s.uploadImages.execute({ productId: "nope", files: [file(PNG)] }, adminCtx()),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("menolak file lebih dari 5 MB sebagai PayloadTooLarge dan tidak meng-upload apa pun", async () => {
    const { s, product } = await setup();
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big[0] = 0xff;
    const error = await s.uploadImages
      .execute({ productId: product.id, files: [file(PNG), file(big)] }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PayloadTooLargeError);
    expect((error as Error).message).toBe("file too large");
    expect(s.storage.objects.size).toBe(0);
    // Tepat 5 MB masih boleh.
    const exact = new Uint8Array(5 * 1024 * 1024);
    exact[0] = 0xff;
    await expect(
      s.uploadImages.execute({ productId: product.id, files: [file(exact)] }, adminCtx()),
    ).resolves.toHaveLength(1);
  });

  it("menolak PDF walau namanya .jpg, dan tipe tidak dikenal; satu file buruk menggagalkan semuanya", async () => {
    const { s, product } = await setup();
    const error = await s.uploadImages
      .execute({ productId: product.id, files: [file(PNG), file(PDF, "palsu.jpg")] }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UnsupportedMediaTypeError);
    expect((error as Error).message).toBe("unsupported file type");
    await expect(
      s.uploadImages.execute(
        { productId: product.id, files: [file(Uint8Array.from([1, 2, 3]), "x.png")] },
        adminCtx(),
      ),
    ).rejects.toBeInstanceOf(UnsupportedMediaTypeError);
    expect(s.storage.objects.size).toBe(0);
    expect(s.store.images).toHaveLength(0);
  });

  it("menolak 0 file dan lebih dari 10 file", async () => {
    const { s, product } = await setup();
    await expect(
      s.uploadImages.execute({ productId: product.id, files: [] }, adminCtx()),
    ).rejects.toThrow("no files uploaded");
    const many = Array.from({ length: 11 }, () => file(PNG));
    await expect(
      s.uploadImages.execute({ productId: product.id, files: many }, adminCtx()),
    ).rejects.toThrow("at most 10 files per upload");
  });

  it("kalau insert baris gagal, objek yang sudah ter-upload dihapus dan error asli dilempar", async () => {
    const { s, product } = await setup();
    const failure = new Error("db down");
    s.repos.productImages.failOnCreate = failure;
    const error = await s.uploadImages
      .execute({ productId: product.id, files: [file(PNG), file(JPEG)] }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBe(failure);
    expect(s.storage.objects.size).toBe(0);
    expect(s.storage.deleted).toHaveLength(2);
    expect(s.store.images).toHaveLength(0);
  });

  it("kalau upload ke storage gagal di tengah jalan, objek sebelumnya dibersihkan", async () => {
    const { s, product } = await setup();
    s.storage.failOnPut = 2;
    const error = await s.uploadImages
      .execute({ productId: product.id, files: [file(PNG), file(JPEG)] }, adminCtx())
      .catch((e: unknown) => e);
    expect((error as Error).message).toBe("storage unavailable");
    expect(s.storage.objects.size).toBe(0);
    expect(s.storage.deleted).toHaveLength(1);
  });

  it("error saat membersihkan hanya dicatat warn dan tidak menutupi error asli", async () => {
    const { s, product } = await setup();
    s.repos.productImages.failOnCreate = new Error("db down");
    s.storage.delete = async () => {
      throw new Error("delete gagal");
    };
    const error = await s.uploadImages
      .execute({ productId: product.id, files: [file(PNG)] }, adminCtx())
      .catch((e: unknown) => e);
    expect((error as Error).message).toBe("db down");
    expect(s.logger.logged.filter((l) => l.level === "warn")).toHaveLength(1);
  });
});

describe("UpdateProductImageUseCase dan DeleteProductImageUseCase", () => {
  async function withImage(s: CatalogSetup, productId: string) {
    return s.repos.productImages.seed({ productId, objectKey: `products/${productId}/a.png` });
  }

  it("mengubah altText, sortOrder, dan varian dengan actor", async () => {
    const { s, product, blk } = await setup();
    const image = await withImage(s, product.id);
    const updated = await s.updateImage.execute(
      { id: image.id, altText: "Baru", sortOrder: 3, variantId: blk?.id },
      adminCtx("a-5"),
    );
    expect(updated).toEqual({
      id: image.id,
      url: `http://storage.test/${image.objectKey}`,
      altText: "Baru",
      mediaId: null,
      variantId: blk?.id ?? "",
      sortOrder: 3,
    });
    expect(image.updatedBy).toBe("admin:a-5");
    expect(
      (await s.updateImage.execute({ id: image.id, altText: null, variantId: null }, adminCtx()))
        .variantId,
    ).toBeNull();
  });

  it("menolak gambar tidak ada dan varian milik produk lain", async () => {
    const { s, product } = await setup();
    await expect(s.updateImage.execute({ id: "nope", altText: "x" }, adminCtx())).rejects.toThrow(
      "image not found",
    );
    const image = await withImage(s, product.id);
    const other = s.repos.products.seed({ categoryId: s.sofa.id, name: "Lain", baseSku: "LAIN" });
    const foreign = s.repos.variants.seed({ productId: other.id, sku: "LAIN-A" });
    await expect(
      s.updateImage.execute({ id: image.id, variantId: foreign.id }, adminCtx()),
    ).rejects.toThrow("variant does not belong to product");
  });

  it("delete men-soft delete baris tapi TIDAK menghapus objek di storage", async () => {
    const { s, product } = await setup();
    const image = await withImage(s, product.id);
    s.storage.objects.set(image.objectKey, { body: PNG, contentType: "image/png" });
    expect(await s.deleteImage.execute({ id: image.id }, adminCtx("a-9"))).toEqual({
      id: image.id,
    });
    expect(image.deletedBy).toBe("admin:a-9");
    expect(s.storage.objects.has(image.objectKey)).toBe(true);
    expect(s.storage.deleted).toHaveLength(0);
    await expect(s.deleteImage.execute({ id: image.id }, adminCtx())).rejects.toThrow(
      "image not found",
    );
  });

  it("detail produk menampilkan gambar berurutan dengan URL, dan hapus produk ikut men-soft delete gambar", async () => {
    const { s, product } = await setup();
    s.repos.productImages.seed({ productId: product.id, objectKey: "k/b.png", sortOrder: 2 });
    s.repos.productImages.seed({
      productId: product.id,
      objectKey: "k/a.png",
      sortOrder: 1,
      altText: "A",
    });
    const detail = await s.getProduct.execute({ id: product.id });
    expect(detail.images.map((i) => [i.url, i.altText])).toEqual([
      ["http://storage.test/k/a.png", "A"],
      ["http://storage.test/k/b.png", null],
    ]);
    const list = await s.listProducts.execute({ page: 1, limit: 5 });
    expect(list.items[0]?.thumbnailUrl).toBe("http://storage.test/k/a.png");
    await s.deleteProduct.execute({ id: product.id }, adminCtx("a-9"));
    expect(s.store.images.every((i) => i.deletedBy === "admin:a-9")).toBe(true);
    expect(s.storage.deleted).toHaveLength(0);
  });
});
