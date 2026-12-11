import { afterAll, describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createIntegrationContext } from "../../../tests/helpers/int-context";
import { createProductFixture } from "../../../tests/helpers/int-fixtures";
import { rejectionOf } from "../../../tests/helpers/rejection";
import { createContainer } from "../../container";
import { BusinessRuleError } from "../../domain/shared/errors";

const ctx = createIntegrationContext();
const container = await createContainer(ctx.config);
afterAll(async () => {
  await container.shutdown();
  await ctx.pool.end();
});

const update = container.useCases.catalog.updateProduct;

/** PATCH produk dengan varian campuran (update / baru / hapus) lewat DB sungguhan. */
describe("UpdateProductUseCase — varian campuran (DB)", () => {
  it("update + varian baru + hapus tersimpan bersama dalam satu PATCH", async () => {
    const f = await createProductFixture(ctx, {
      variants: [{ price: 100_000 }, { price: 200_000 }],
    });
    const [keep, drop] = f.variants;
    if (!keep || !drop) throw new Error("fixture");
    const newSku = `${f.product.baseSku}-NEW`;

    await update.execute(
      {
        id: f.product.id,
        variants: [
          { id: keep.id, sku: keep.sku, price: 150_000, visibility: "visible" },
          { sku: newSku, price: 300_000, visibility: "visible" },
        ],
      },
      adminCtx(),
    );

    const active = await ctx.repos.variants.listByProduct(f.product.id);
    expect(active.map((v) => [v.sku, v.price]).sort()).toEqual(
      [
        [keep.sku, 150_000],
        [newSku, 300_000],
      ].sort(),
    );
    expect(active.some((v) => v.id === drop.id)).toBe(false);
  });

  it("satu varian gagal validasi → tidak ada perubahan sama sekali (update, baru, dan hapus)", async () => {
    const f = await createProductFixture(ctx, {
      variants: [{ price: 100_000 }, { price: 200_000 }],
    });
    const [keep, drop] = f.variants;
    if (!keep || !drop) throw new Error("fixture");

    const attempt = update.execute(
      {
        id: f.product.id,
        name: "Nama Baru Tidak Boleh Tersimpan",
        variants: [
          { id: keep.id, sku: keep.sku, price: 999_000, visibility: "visible" },
          // SKU baru tanpa awalan base SKU → validasi gagal; `drop` tidak disebut → akan dihapus
          { sku: "SKU-SALAH-PREFIX", price: 1_000, visibility: "visible" },
        ],
      },
      adminCtx(),
    );
    expect(await rejectionOf(attempt)).toBeInstanceOf(BusinessRuleError);

    const after = await ctx.repos.variants.listByProduct(f.product.id);
    expect(after.map((v) => [v.sku, v.price]).sort()).toEqual(
      [
        [keep.sku, 100_000],
        [drop.sku, 200_000],
      ].sort(),
    );
    expect((await ctx.repos.products.findById(f.product.id))?.name).toBe(f.product.name);
    expect(await ctx.repos.variants.findBySkus([`${f.product.baseSku}-NEW`])).toEqual([]);
  });
});
