import { describe, expect, it } from "bun:test";
import type { StoredVariant } from "../../../tests/fakes/in-memory-catalog-store";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createFakeAccess } from "../../../tests/helpers/fake-access";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import { CreateColorUseCase } from "./create-color.use-case";
import { DeleteColorUseCase } from "./delete-color.use-case";
import { GetColorUseCase } from "./get-color.use-case";
import { ListColorsUseCase } from "./list-colors.use-case";
import { UpdateColorUseCase } from "./update-color.use-case";

function setup() {
  const access = createFakeAccess();
  const colors = access.colors;
  let counter = 0;
  const ids = { next: () => `color-${++counter}` };
  return {
    access,
    colors,
    create: new CreateColorUseCase({
      colors,
      finishes: access.finishes,
      media: access.media,
      ids,
    }),
    update: new UpdateColorUseCase({ colors, finishes: access.finishes, media: access.media }),
    remove: new DeleteColorUseCase({ colors }),
    get: new GetColorUseCase({ colors, media: access.media }),
    list: new ListColorsUseCase({ colors, media: access.media }),
  };
}

describe("CreateColorUseCase", () => {
  it("membuat warna dengan hex huruf besar dan mencatat actor", async () => {
    const { create } = setup();
    const created = await create.execute(
      { name: " Natural Oak ", hexCode: "#c8a165" },
      adminCtx("a-1"),
    );
    expect(created).toMatchObject({
      id: "color-1",
      name: "Natural Oak",
      hexCode: "#C8A165",
      createdBy: "admin:a-1",
      updatedBy: "admin:a-1",
    });
  });

  it("menolak hex code yang salah", async () => {
    const { create } = setup();
    const error = await create
      .execute({ name: "Merah", hexCode: "merah" }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("invalid hex code");
  });

  it("menolak nama duplikat tanpa membedakan huruf, tapi nama warna terhapus boleh dipakai lagi", async () => {
    const { create, access } = setup();
    const old = access.colors.seed({ name: "Hitam" });
    const error = await create
      .execute({ name: "HITAM", hexCode: "#000000" }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as Error).message).toBe("color name already exists");
    old.deletedBy = "admin:x";
    await expect(
      create.execute({ name: "Hitam", hexCode: "#000000" }, adminCtx()),
    ).resolves.toBeDefined();
  });
});

describe("UpdateColorUseCase", () => {
  it("mengubah nama dan hex, mencatat updatedBy", async () => {
    const { create, update } = setup();
    const created = await create.execute({ name: "Putih", hexCode: "#ffffff" }, adminCtx("a-1"));
    const updated = await update.execute(
      { id: created.id, name: "Putih Tulang", hexCode: "#f5f5dc" },
      adminCtx("a-2"),
    );
    expect(updated).toMatchObject({
      name: "Putih Tulang",
      hexCode: "#F5F5DC",
      createdBy: "admin:a-1",
      updatedBy: "admin:a-2",
    });
  });

  it("menolak warna yang tidak ada, hex salah, dan nama milik warna lain; menerima nama sendiri", async () => {
    const { access, update } = setup();
    const hitam = access.colors.seed({ name: "Hitam" });
    access.colors.seed({ name: "Putih" });
    await expect(update.execute({ id: "nope", name: "X" }, adminCtx())).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(
      update.execute({ id: hitam.id, hexCode: "zzz" }, adminCtx()),
    ).rejects.toBeInstanceOf(BusinessRuleError);
    await expect(
      update.execute({ id: hitam.id, name: "putih" }, adminCtx()),
    ).rejects.toBeInstanceOf(ConflictError);
    expect((await update.execute({ id: hitam.id, name: "HITAM" }, adminCtx())).name).toBe("HITAM");
  });
});

describe("DeleteColorUseCase", () => {
  it("men-soft delete warna yang tidak dipakai dengan actor", async () => {
    const { access, remove } = setup();
    const color = access.colors.seed({ name: "Hitam" });
    expect(await remove.execute({ id: color.id }, adminCtx("a-9"))).toEqual({ id: color.id });
    expect(color.deletedBy).toBe("admin:a-9");
  });

  it("menolak warna yang tidak ada dan warna yang dipakai varian aktif", async () => {
    const { access, remove } = setup();
    await expect(remove.execute({ id: "nope" }, adminCtx())).rejects.toBeInstanceOf(NotFoundError);
    const color = access.colors.seed({ name: "Hitam" });
    const at = new Date();
    const variant: StoredVariant = {
      id: crypto.randomUUID(),
      productId: crypto.randomUUID(),
      sku: "X-1",
      colorId: color.id,
      price: 1000,
      compareAtPrice: null,
      visibility: "visible",
      sortOrder: 0,
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      deletedBy: null,
    };
    access.catalogStore.variants.push(variant);
    const error = await remove.execute({ id: color.id }, adminCtx()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as Error).message).toBe("color is in use");
    variant.deletedBy = "admin:x";
    await expect(remove.execute({ id: color.id }, adminCtx())).resolves.toEqual({ id: color.id });
  });
});

describe("GetColorUseCase dan ListColorsUseCase", () => {
  it("get mengembalikan warna dan melempar NotFoundError", async () => {
    const { access, get } = setup();
    const color = access.colors.seed({ name: "Hitam", hexCode: "#000000" });
    expect((await get.execute({ id: color.id })).hexCode).toBe("#000000");
    const error = await get.execute({ id: "nope" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    expect((error as Error).message).toBe("color not found");
  });

  it("list mengurutkan nama, mendukung search dan pagination, mengecualikan yang terhapus", async () => {
    const { access, list } = setup();
    for (const name of ["Putih", "Hitam", "Natural Oak"]) access.colors.seed({ name });
    access.colors.seed({ name: "Abu", deletedBy: "admin:x" });
    expect((await list.execute({ page: 1, limit: 10 })).items.map((c) => c.name)).toEqual([
      "Hitam",
      "Natural Oak",
      "Putih",
    ]);
    expect(
      (await list.execute({ page: 1, limit: 10, search: "oak" })).items.map((c) => c.name),
    ).toEqual(["Natural Oak"]);
    const page2 = await list.execute({ page: 2, limit: 2 });
    expect(page2.items.map((c) => c.name)).toEqual(["Putih"]);
    expect(page2.total).toBe(3);
  });
});
