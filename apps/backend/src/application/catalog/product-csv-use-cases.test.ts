import { describe, expect, it } from "bun:test";
import { parse } from "csv-parse/sync";
import { productInput, setupCatalog } from "../../../tests/helpers/catalog-setup";
import { adminCtx } from "../../../tests/helpers/contexts";
import { addMedia } from "../../../tests/helpers/media-fixtures";
import { PRODUCT_CSV_COLUMNS } from "./product-csv";

describe("export CSV produk", () => {
  it("satu baris per varian dengan kolom persis seperti backend lama", async () => {
    const s = setupCatalog();
    s.store.careInstructions.push({ id: "care-1", instruction: "Lap kain lembap", sortOrder: 1 });
    addMedia(s.access.mediaStore, "m-1");
    await s.createProduct.execute(
      productInput(s, {
        careInstructionIds: ["care-1"],
        mediaIds: ["m-1"],
        boxDimension: { widthCm: 210, depthCm: 100, heightCm: 90, weightGrams: 45_000 },
        variants: [
          {
            sku: "SOFA-001-BLK",
            colorId: s.black.id,
            price: 4_500_000,
            discountPercent: 10,
            capitalPrice: 2_000_000,
            visibility: "visible",
            initialStock: 5,
            imageMediaIds: ["m-1"],
          },
          { sku: "SOFA-001-WHT", price: 4_500_000, visibility: "hidden" },
        ],
      }),
      adminCtx(),
    );
    const csv = await s.exportCsv.execute();
    expect(csv.split("\n")[0]).toBe(PRODUCT_CSV_COLUMNS.join(","));
    const rows = parse(csv, { columns: true }) as Record<string, string>[];
    expect(rows).toHaveLength(2);
    const blk = rows.find((r) => r.variantSku === "SOFA-001-BLK");
    expect(blk).toMatchObject({
      productName: "Sofa Alpha",
      baseSku: "SOFA-001",
      categoryName: "Sofa",
      status: "published",
      careInstructions: "Lap kain lembap",
      boxDimensionWeight: "45000",
      mediaUrls: "http://storage.test/media/m-1.png",
      variantColor: "Hitam",
      variantPrice: "4500000",
      variantCapitalPrice: "2000000",
      variantDiscountPercent: "10",
      variantInitialStock: "5",
      variantImageUrls: "http://storage.test/media/m-1.png",
    });
    expect(rows.find((r) => r.variantSku === "SOFA-001-WHT")).toMatchObject({
      variantVisibility: "hidden",
      variantColor: "",
    });
  });
});

describe("import CSV produk", () => {
  it("export lalu import ulang ke katalog kosong menghasilkan failed: 0", async () => {
    const source = setupCatalog();
    source.store.careInstructions.push({
      id: "care-1",
      instruction: "Lap kain lembap",
      sortOrder: 1,
    });
    addMedia(source.access.mediaStore, "m-1");
    await source.createProduct.execute(
      productInput(source, { careInstructionIds: ["care-1"], mediaIds: ["m-1"] }),
      adminCtx(),
    );
    const csv = await source.exportCsv.execute();

    // Katalog tujuan: kategori, warna, care instruction, dan media sama, tapi belum ada produk.
    const target = setupCatalog();
    target.store.careInstructions.push({
      id: "care-1",
      instruction: "Lap kain lembap",
      sortOrder: 1,
    });
    addMedia(target.access.mediaStore, "m-1");
    const summary = await target.importCsv.execute(csv, adminCtx("a-9"));
    expect(summary).toMatchObject({ total: 1, success: 1, failed: 0 });
    expect(summary.results[0]).toMatchObject({ row: 2, baseSku: "SOFA-001", status: "success" });

    const reExport = await target.exportCsv.execute();
    expect(reExport).toBe(csv);
    expect(target.store.products[0]?.createdBy).toBe("admin:a-9");
  });

  it("baris gagal tidak menggagalkan baris lain; error per produk dilaporkan", async () => {
    const s = setupCatalog();
    await s.createProduct.execute(productInput(s), adminCtx());
    const header = PRODUCT_CSV_COLUMNS.join(",");
    const base = (overrides: Record<string, string>) => {
      const row: Record<string, string> = {
        productName: `Produk ${overrides.baseSku ?? "AAA-001"}`,
        baseSku: "AAA-001",
        categoryName: "Sofa",
        collectionSlug: "",
        status: "draft",
        description: "",
        materialInformation: "",
        lowStockAlert: "",
        careInstructions: "",
        productDimensionWidth: "",
        productDimensionDepth: "",
        productDimensionHeight: "",
        productDimensionWeight: "1000",
        productDimensionImageUrl: "",
        boxDimensionWidth: "",
        boxDimensionDepth: "",
        boxDimensionHeight: "",
        boxDimensionWeight: "",
        boxDimensionImageUrl: "",
        mediaUrls: "",
        variantSku: "AAA-001-X",
        variantColor: "",
        variantVisibility: "visible",
        variantPrice: "1000",
        variantCapitalPrice: "",
        variantDiscountPercent: "",
        variantMarketplacePrice: "",
        variantInitialStock: "2",
        variantImageUrls: "",
        ...overrides,
      };
      return PRODUCT_CSV_COLUMNS.map((c) => row[c]).join(",");
    };
    const csv = [
      header,
      base({ baseSku: "AAA-001", variantSku: "AAA-001-X" }), // ok
      base({ baseSku: "AAA-002", variantSku: "AAA-002-X", categoryName: "Tidak Ada" }), // kategori
      base({ baseSku: "SOFA-001", variantSku: "SOFA-001-Z" }), // base sku sudah ada
      base({ baseSku: "AAA-004", variantSku: "AAA-004-X", status: "weird" }), // status
      base({ baseSku: "AAA-005", variantSku: "AAA-005-X", variantPrice: "abc" }), // angka
    ].join("\n");
    const summary = await s.importCsv.execute(csv, adminCtx());
    expect(summary).toMatchObject({ total: 5, success: 1, failed: 4 });
    const errors = Object.fromEntries(summary.results.map((r) => [r.baseSku, r.error]));
    expect(errors["AAA-002"]).toContain('category "Tidak Ada" not found');
    expect(errors["SOFA-001"]).toBe("base sku already exists");
    expect(errors["AAA-004"]).toContain("tidak valid");
    expect(errors["AAA-005"]).toContain("harus berupa angka");
    expect(s.store.products.map((p) => p.baseSku).sort()).toEqual(["AAA-001", "SOFA-001"]);
  });

  it("menolak CSV kosong, tidak valid, atau header tidak lengkap", async () => {
    const s = setupCatalog();
    await expect(s.importCsv.execute("", adminCtx())).rejects.toThrow("csv kosong");
    await expect(s.importCsv.execute("productName\nx", adminCtx())).rejects.toThrow(
      "kolom CSV tidak lengkap",
    );
  });
});
