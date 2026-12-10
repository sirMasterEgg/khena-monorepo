import { describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createFakeAccess } from "../../../tests/helpers/fake-access";
import { fakeProduct } from "../../../tests/helpers/seed-catalog";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import { CreateCategoryUseCase } from "./create-category.use-case";
import { DeleteCategoryUseCase } from "./delete-category.use-case";
import { GetCategoryUseCase } from "./get-category.use-case";
import { ListCategoriesUseCase } from "./list-categories.use-case";
import { ListPublicCategoriesUseCase } from "./list-public-categories.use-case";
import { UpdateCategoryUseCase } from "./update-category.use-case";

function setup() {
  const access = createFakeAccess();
  const categories = access.categories;
  let counter = 0;
  const ids = { next: () => `cat-${++counter}` };
  return {
    access,
    categories,
    roomTypeId: access.catalogStore.defaultRoomType().id,
    create: new CreateCategoryUseCase({ categories, roomTypes: access.roomTypes, ids }),
    update: new UpdateCategoryUseCase({ categories, roomTypes: access.roomTypes }),
    remove: new DeleteCategoryUseCase({ categories }),
    get: new GetCategoryUseCase({ categories }),
    list: new ListCategoriesUseCase({ categories }),
    listPublic: new ListPublicCategoriesUseCase({ categories }),
  };
}

describe("CreateCategoryUseCase", () => {
  it("membuat slug otomatis dari nama dan mencatat actor", async () => {
    const { create, roomTypeId } = setup();
    const created = await create.execute(
      { roomTypeId, name: " Sofa & Kursi Tamu ", status: "published" },
      adminCtx("a-1"),
    );
    expect(created).toMatchObject({
      id: "cat-1",
      name: "Sofa & Kursi Tamu",
      slug: "sofa-kursi-tamu",
      status: "published",
      sortOrder: 0,
      productCount: 0,
      createdBy: "admin:a-1",
      updatedBy: "admin:a-1",
    });
  });

  it("memakai slug custom dan sortOrder dari input", async () => {
    const { create, roomTypeId } = setup();
    const created = await create.execute(
      { roomTypeId, name: "Meja", slug: "meja-makan", status: "draft", sortOrder: 5 },
      adminCtx(),
    );
    expect(created).toMatchObject({ slug: "meja-makan", status: "draft", sortOrder: 5 });
  });

  it("menolak slug custom yang tidak valid", async () => {
    const { create, roomTypeId } = setup();
    const error = await create
      .execute({ roomTypeId, name: "Meja", slug: "Meja Makan", status: "draft" }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("invalid slug");
  });

  it("menolak nama yang menghasilkan slug kosong", async () => {
    const { create, roomTypeId } = setup();
    await expect(
      create.execute({ roomTypeId, name: "!!!", status: "draft" }, adminCtx()),
    ).rejects.toThrow("invalid slug");
  });

  it("menolak slug duplikat, tapi slug kategori yang sudah dihapus boleh dipakai lagi", async () => {
    const { create, access, roomTypeId } = setup();
    const old = access.categories.seed({ name: "Sofa", slug: "sofa" });
    const error = await create
      .execute({ roomTypeId, name: "Sofa", status: "published" }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as Error).message).toBe("slug already exists");
    old.deletedBy = "admin:x";
    expect(
      (await create.execute({ roomTypeId, name: "Sofa", status: "published" }, adminCtx())).slug,
    ).toBe("sofa");
  });
});

describe("UpdateCategoryUseCase", () => {
  it("mengubah field dan mencatat updatedBy tanpa mengubah createdBy", async () => {
    const { create, update, roomTypeId } = setup();
    const created = await create.execute(
      { roomTypeId, name: "Sofa", status: "draft" },
      adminCtx("a-1"),
    );
    const updated = await update.execute(
      { id: created.id, name: "Sofa Baru", status: "published", sortOrder: 3 },
      adminCtx("a-2"),
    );
    expect(updated).toMatchObject({
      name: "Sofa Baru",
      status: "published",
      sortOrder: 3,
      slug: "sofa",
      createdBy: "admin:a-1",
      updatedBy: "admin:a-2",
    });
  });

  it("mempertahankan productCount", async () => {
    const { access, update } = setup();
    const category = access.categories.seed({ name: "Sofa", slug: "sofa" });
    access.catalogStore.products.push(fakeProduct({ categoryId: category.id }));
    expect(
      (await update.execute({ id: category.id, name: "Sofa 2" }, adminCtx())).productCount,
    ).toBe(1);
  });

  it("menolak kategori yang tidak ada", async () => {
    const { update } = setup();
    await expect(update.execute({ id: "nope", name: "X" }, adminCtx())).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("menolak slug milik kategori lain, menerima slug miliknya sendiri", async () => {
    const { access, update } = setup();
    access.categories.seed({ name: "Meja", slug: "meja" });
    const sofa = access.categories.seed({ name: "Sofa", slug: "sofa" });
    await expect(update.execute({ id: sofa.id, slug: "meja" }, adminCtx())).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(
      (await update.execute({ id: sofa.id, slug: "sofa", name: "Sofa 2" }, adminCtx())).slug,
    ).toBe("sofa");
  });

  it("menolak slug yang tidak valid", async () => {
    const { access, update } = setup();
    const sofa = access.categories.seed({ name: "Sofa", slug: "sofa" });
    await expect(
      update.execute({ id: sofa.id, slug: "Slug Salah" }, adminCtx()),
    ).rejects.toBeInstanceOf(BusinessRuleError);
  });
});

describe("DeleteCategoryUseCase", () => {
  it("men-soft delete kategori tanpa produk dengan actor", async () => {
    const { access, remove } = setup();
    const category = access.categories.seed({ name: "Sofa", slug: "sofa" });
    expect(await remove.execute({ id: category.id }, adminCtx("a-9"))).toEqual({ id: category.id });
    expect(category.deletedBy).toBe("admin:a-9");
  });

  it("menolak kategori yang tidak ada", async () => {
    const { remove } = setup();
    await expect(remove.execute({ id: "nope" }, adminCtx())).rejects.toBeInstanceOf(NotFoundError);
  });

  it("menolak kategori yang masih punya produk aktif, tapi produk terhapus tidak dihitung", async () => {
    const { access, remove } = setup();
    const category = access.categories.seed({ name: "Sofa", slug: "sofa" });
    const product = fakeProduct({ categoryId: category.id });
    access.catalogStore.products.push(product);
    const error = await remove.execute({ id: category.id }, adminCtx()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as Error).message).toBe("category has products");
    product.deletedBy = "admin:x";
    await expect(remove.execute({ id: category.id }, adminCtx())).resolves.toEqual({
      id: category.id,
    });
  });
});

describe("GetCategoryUseCase dan ListCategoriesUseCase", () => {
  it("get mengembalikan kategori dengan productCount dan melempar NotFoundError", async () => {
    const { access, get } = setup();
    const category = access.categories.seed({ name: "Sofa", slug: "sofa" });
    access.catalogStore.products.push(
      fakeProduct({ categoryId: category.id }),
      fakeProduct({ categoryId: category.id }),
    );
    expect((await get.execute({ id: category.id })).productCount).toBe(2);
    const error = await get.execute({ id: "nope" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    expect((error as Error).message).toBe("category not found");
  });

  it("list memfilter status dan pencarian nama, mengurutkan sortOrder lalu nama, dan mengecualikan yang terhapus", async () => {
    const { access, list } = setup();
    access.categories.seed({ name: "Meja", slug: "meja", sortOrder: 2 });
    access.categories.seed({ name: "Sofa", slug: "sofa", sortOrder: 1 });
    access.categories.seed({ name: "Kursi", slug: "kursi", sortOrder: 1, status: "draft" });
    access.categories.seed({ name: "Lemari", slug: "lemari", deletedBy: "admin:x" });
    const all = await list.execute({ page: 1, limit: 10 });
    expect(all.items.map((c) => c.name)).toEqual(["Kursi", "Sofa", "Meja"]);
    expect(all.total).toBe(3);
    expect(
      (await list.execute({ page: 1, limit: 10, status: "draft" })).items.map((c) => c.name),
    ).toEqual(["Kursi"]);
    expect(
      (await list.execute({ page: 1, limit: 10, search: "SOF" })).items.map((c) => c.name),
    ).toEqual(["Sofa"]);
    expect((await list.execute({ page: 2, limit: 2 })).items.map((c) => c.name)).toEqual(["Meja"]);
  });
});

describe("ListPublicCategoriesUseCase", () => {
  it("hanya mengembalikan kategori published yang belum dihapus", async () => {
    const { access, listPublic } = setup();
    access.categories.seed({ name: "Sofa", slug: "sofa", sortOrder: 2 });
    access.categories.seed({ name: "Meja", slug: "meja", sortOrder: 1 });
    access.categories.seed({ name: "Lemari", slug: "lemari", status: "draft" });
    access.categories.seed({ name: "Kursi", slug: "kursi", deletedBy: "admin:x" });
    const result = await listPublic.execute({ page: 1, limit: 10 });
    expect(result.items.map((c) => c.name)).toEqual(["Meja", "Sofa"]);
    expect(result.total).toBe(2);
  });
});
