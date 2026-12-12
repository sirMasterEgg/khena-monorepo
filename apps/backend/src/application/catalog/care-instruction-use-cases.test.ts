import { describe, expect, it } from "bun:test";
import { productInput, setupCatalog } from "../../../tests/helpers/catalog-setup";
import { adminCtx } from "../../../tests/helpers/contexts";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import {
  CreateCareInstructionUseCase,
  DeleteCareInstructionUseCase,
  ListCareInstructionsUseCase,
  SeedDefaultCareInstructionsUseCase,
  UpdateCareInstructionUseCase,
} from "./care-instruction-use-cases";

function setup() {
  const s = setupCatalog();
  const deps = { careInstructions: s.access.careInstructions };
  let counter = 0;
  const ids = { next: () => `care-${++counter}` };
  return {
    ...s,
    list: new ListCareInstructionsUseCase(deps),
    create: new CreateCareInstructionUseCase({ ...deps, ids }),
    update: new UpdateCareInstructionUseCase(deps),
    remove: new DeleteCareInstructionUseCase(deps),
    seedDefault: new SeedDefaultCareInstructionsUseCase({ ...deps, ids }),
  };
}

describe("catalog.care_instruction.list", () => {
  it("urut sortOrder lalu teks", async () => {
    const s = setup();
    await s.create.execute({ instruction: "Zeta", sortOrder: 1 }, adminCtx());
    await s.create.execute({ instruction: "Beta", sortOrder: 2 }, adminCtx());
    await s.create.execute({ instruction: "Alpha", sortOrder: 2 }, adminCtx());
    const items = await s.list.execute();
    expect(items.map((c) => c.instruction)).toEqual(["Zeta", "Alpha", "Beta"]);
  });
});

describe("catalog.care_instruction.create", () => {
  it("memangkas teks, mengisi audit, dan menaruh di urutan terakhir", async () => {
    const s = setup();
    await s.create.execute({ instruction: "Pertama", sortOrder: 7 }, adminCtx());
    const created = await s.create.execute({ instruction: "  Lap kering  " }, adminCtx());
    expect(created).toMatchObject({ instruction: "Lap kering", sortOrder: 8 });
    expect(created.createdBy).toStartWith("admin:");
    expect(created.updatedBy).toBe(created.createdBy);
  });

  it("menolak teks di luar 3–255 karakter", async () => {
    const s = setup();
    for (const instruction of ["  ab  ", "x".repeat(256)]) {
      await expect(s.create.execute({ instruction }, adminCtx())).rejects.toThrow(
        new BusinessRuleError("invalid care instruction"),
      );
    }
    expect(await s.list.execute()).toEqual([]);
  });

  it("menolak duplikat tanpa membedakan huruf besar/kecil", async () => {
    const s = setup();
    await s.create.execute({ instruction: "Lap kering" }, adminCtx());
    await expect(s.create.execute({ instruction: "LAP KERING" }, adminCtx())).rejects.toThrow(
      new ConflictError("care instruction already exists"),
    );
  });
});

describe("catalog.care_instruction.update", () => {
  it("mengubah teks dan urutan, termasuk hanya huruf besar teks sendiri", async () => {
    const s = setup();
    const care = await s.create.execute({ instruction: "Lap kering" }, adminCtx());
    const updated = await s.update.execute(
      { id: care.id, instruction: "Lap Kering", sortOrder: 9 },
      adminCtx(),
    );
    expect(updated).toMatchObject({ instruction: "Lap Kering", sortOrder: 9 });
    const reordered = await s.update.execute({ id: care.id, sortOrder: 2 }, adminCtx());
    expect(reordered).toMatchObject({ instruction: "Lap Kering", sortOrder: 2 });
    expect(reordered.updatedBy).toStartWith("admin:");
  });

  it("menolak teks tidak valid, teks milik baris lain, dan id tak dikenal", async () => {
    const s = setup();
    await s.create.execute({ instruction: "Lap kering" }, adminCtx());
    const other = await s.create.execute({ instruction: "Jauhkan dari api" }, adminCtx());
    await expect(s.update.execute({ id: other.id, instruction: "a" }, adminCtx())).rejects.toThrow(
      BusinessRuleError,
    );
    await expect(
      s.update.execute({ id: other.id, instruction: "lap kering" }, adminCtx()),
    ).rejects.toThrow(ConflictError);
    await expect(s.update.execute({ id: "tidak-ada", sortOrder: 1 }, adminCtx())).rejects.toThrow(
      new NotFoundError("care instruction not found"),
    );
  });
});

describe("catalog.care_instruction.delete", () => {
  it("soft delete; teksnya boleh dipakai lagi", async () => {
    const s = setup();
    const care = await s.create.execute({ instruction: "Lap kering" }, adminCtx());
    expect(await s.remove.execute({ id: care.id }, adminCtx())).toEqual({ id: care.id });
    expect(await s.list.execute()).toEqual([]);
    expect(s.store.careInstructions[0]?.deletedBy).toStartWith("admin:");
    await s.create.execute({ instruction: "Lap kering" }, adminCtx());
  });

  it("menolak id tak dikenal", async () => {
    const s = setup();
    await expect(s.remove.execute({ id: "tidak-ada" }, adminCtx())).rejects.toThrow(NotFoundError);
  });

  it("menolak saat dipakai produk, mengizinkan setelah produknya terhapus", async () => {
    const s = setup();
    const care = await s.create.execute({ instruction: "Lap kering" }, adminCtx());
    const product = await s.createProduct.execute(
      productInput(s, { careInstructionIds: [care.id] }),
      adminCtx(),
    );
    await expect(s.remove.execute({ id: care.id }, adminCtx())).rejects.toThrow(
      new ConflictError("care instruction is in use"),
    );
    await s.access.products.softDelete(product.product.id, adminCtx().actor);
    await s.remove.execute({ id: care.id }, adminCtx());
  });
});

describe("catalog.care_instruction.seed_default", () => {
  const instructions = ["Satu kalimat.", "Dua kalimat."];

  it("seed dua kali tidak menduplikasi", async () => {
    const s = setup();
    expect(await s.seedDefault.execute({ instructions }, adminCtx())).toEqual({ inserted: 2 });
    expect(await s.seedDefault.execute({ instructions }, adminCtx())).toEqual({ inserted: 0 });
    expect((await s.list.execute()).map((c) => [c.instruction, c.sortOrder])).toEqual([
      ["Satu kalimat.", 1],
      ["Dua kalimat.", 2],
    ]);
  });

  it("tidak menambah apa pun kalau admin sudah punya daftar sendiri", async () => {
    const s = setup();
    await s.create.execute({ instruction: "Daftar admin" }, adminCtx());
    expect(await s.seedDefault.execute({ instructions }, adminCtx())).toEqual({ inserted: 0 });
  });
});
