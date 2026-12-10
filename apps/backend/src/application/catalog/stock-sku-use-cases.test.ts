import { describe, expect, it } from "bun:test";
import { setupCatalog } from "../../../tests/helpers/catalog-setup";
import { adminCtx } from "../../../tests/helpers/contexts";
import { BusinessRuleError, NotFoundError } from "../../domain/shared/errors";
import { NodeCsvCodec } from "../../infrastructure/csv/csv-codec";
import {
  AdjustStockBySkuUseCase,
  BulkAdjustExampleUseCase,
  BulkAdjustStockUseCase,
} from "./stock-sku-use-cases";

function setup() {
  const s = setupCatalog();
  const product = s.repos.products.seed({ categoryId: s.sofa.id, name: "Kursi", baseSku: "KRS" });
  const a = s.repos.variants.seed({ productId: product.id, sku: "KRS-A" });
  const b = s.repos.variants.seed({ productId: product.id, sku: "KRS-B" });
  s.repos.stock.seed(a.id, 5);
  let n = 0;
  const ids = { next: () => `mv-${++n}` };
  const csv = new NodeCsvCodec();
  return {
    s,
    a,
    b,
    adjust: new AdjustStockBySkuUseCase({ ids, uow: s.access.uow }),
    bulk: new BulkAdjustStockUseCase({ ids, uow: s.access.uow, csv }),
    example: new BulkAdjustExampleUseCase({ csv }),
    stockOf: async (id: string) => (await s.repos.stock.balances([id])).get(id) ?? 0,
  };
}

describe("AdjustStockBySkuUseCase", () => {
  it("menambah stok, mencatat ledger bersama actor, dan mengunci varian", async () => {
    const t = setup();
    const result = await t.adjust.execute(
      { sku: "KRS-A", adjustmentType: "increase", quantity: 3, reason: " Koreksi " },
      adminCtx("a-9"),
    );
    expect(result).toEqual({
      id: "mv-1",
      sku: "KRS-A",
      adjustmentType: "increase",
      quantity: 3,
      stockBefore: 5,
      stockAfter: 8,
      reason: "Koreksi",
    });
    expect(t.s.store.movements.at(-1)).toMatchObject({
      reason: "adjustment",
      quantity: 3,
      note: "Koreksi",
      createdBy: "admin:a-9",
    });
    expect(t.s.repos.variants.lockCalls).toEqual([[t.a.id]]);
  });

  it("mengurangi stok dan menyimpan reason kosong sebagai null", async () => {
    const t = setup();
    const result = await t.adjust.execute(
      { sku: "KRS-A", adjustmentType: "decrease", quantity: 5 },
      adminCtx(),
    );
    expect(result).toMatchObject({ stockBefore: 5, stockAfter: 0, reason: null });
    expect(t.s.store.movements.at(-1)).toMatchObject({ quantity: -5, note: null });
  });

  it("menolak decrease melebihi stok tanpa menulis ledger", async () => {
    const t = setup();
    const before = t.s.store.movements.length;
    await expect(
      t.adjust.execute({ sku: "KRS-A", adjustmentType: "decrease", quantity: 6 }, adminCtx()),
    ).rejects.toThrow("insufficient stock for KRS-A");
    expect(t.s.store.movements).toHaveLength(before);
  });

  it("menolak SKU tidak ada, jumlah tidak valid, dan alasan terlalu panjang", async () => {
    const t = setup();
    await expect(
      t.adjust.execute({ sku: "NOPE", adjustmentType: "increase", quantity: 1 }, adminCtx()),
    ).rejects.toBeInstanceOf(NotFoundError);
    for (const quantity of [0, -1, 1.5, 100_001]) {
      await expect(
        t.adjust.execute({ sku: "KRS-A", adjustmentType: "increase", quantity }, adminCtx()),
      ).rejects.toThrow("invalid quantity");
    }
    await expect(
      t.adjust.execute(
        { sku: "KRS-A", adjustmentType: "increase", quantity: 1, reason: "x".repeat(501) },
        adminCtx(),
      ),
    ).rejects.toBeInstanceOf(BusinessRuleError);
  });
});

describe("BulkAdjustStockUseCase", () => {
  it("memproses baris campuran: sukses, gagal validasi, SKU tidak ada, stok kurang", async () => {
    const t = setup();
    const csv = [
      "sku,adjustment_type,quantity,reason",
      "KRS-A,in,10,Stock correction", // 1 sukses (5 -> 15)
      ",in,1,", // 2 sku kosong
      "KRS-A,sideways,1,", // 3 tipe salah
      "KRS-A,out,abc,", // 4 qty bukan angka
      "NOPE,in,1,", // 5 sku tidak ada
      "KRS-B,out,1,", // 6 stok 0 -> kurang
      "KRS-A,out,15,Damaged", // 7 sukses (15 -> 0), memakai hasil baris 1
    ].join("\n");
    const result = await t.bulk.execute(csv, adminCtx("a-3"));
    expect(result).toMatchObject({ total: 7, successCount: 2, failedCount: 5 });
    expect(result.results.map((r) => [r.row, r.status, r.error])).toEqual([
      [1, "success", undefined],
      [2, "failed", "sku is required"],
      [3, "failed", "adjustment_type must be in or out"],
      [4, "failed", "quantity must be an integer greater than 0"],
      [5, "failed", "sku not found"],
      [6, "failed", "insufficient stock for KRS-B"],
      [7, "success", undefined],
    ]);
    expect(await t.stockOf(t.a.id)).toBe(0);
    expect(t.s.store.movements.at(-1)).toMatchObject({ note: "Damaged", createdBy: "admin:a-3" });
  });

  it("menolak CSV kosong, kolom kurang, dan CSV rusak dengan pesan Inggris", async () => {
    const t = setup();
    await expect(t.bulk.execute("", adminCtx())).rejects.toThrow("csv is empty");
    await expect(
      t.bulk.execute("sku,adjustment_type,quantity,reason\n", adminCtx()),
    ).rejects.toThrow("csv is empty");
    await expect(t.bulk.execute("sku,quantity\nA,1", adminCtx())).rejects.toThrow(
      "csv is missing columns: adjustment_type, reason",
    );
    await expect(t.bulk.execute('sku,adjustment_type\n"a', adminCtx())).rejects.toThrow(
      "invalid csv",
    );
  });
});

describe("BulkAdjustExampleUseCase", () => {
  it("menghasilkan CSV contoh persis lama", async () => {
    const t = setup();
    expect(await t.example.execute()).toBe(
      "sku,adjustment_type,quantity,reason\n" +
        "CHR-001-BLK,in,10,Stock correction\n" +
        "CHR-001-WHT,out,2,Damaged item\n",
    );
  });
});
