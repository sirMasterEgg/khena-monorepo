import { describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createFakeAccess } from "../../../tests/helpers/fake-access";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import { CategoryStatsUseCase } from "./category-stats.use-case";
import { CreateCategoryUseCase } from "./create-category.use-case";
import { CreateColorUseCase } from "./create-color.use-case";
import { CreateFinishUseCase, DeleteFinishUseCase, ListFinishesUseCase } from "./finish-use-cases";
import { GetColorUseCase } from "./get-color.use-case";
import {
  CreateRoomTypeUseCase,
  DeleteRoomTypeUseCase,
  ListRoomTypesUseCase,
  UpdateRoomTypeUseCase,
} from "./room-type-use-cases";
import { UpdateColorUseCase } from "./update-color.use-case";

function setup() {
  const access = createFakeAccess();
  let counter = 0;
  const ids = { next: () => `id-${++counter}` };
  const media = access.mediaStore;
  const readyImage = (id: string, patch: Record<string, unknown> = {}) => {
    const at = new Date();
    media.media.push({
      id,
      folderId: null,
      name: `${id}.png`,
      originalName: null,
      type: "image",
      mimeType: "image/png",
      extension: "png",
      sizeBytes: 10,
      objectKey: `k/${id}`,
      width: 1,
      height: 1,
      altText: null,
      status: "ready",
      uploadId: null,
      createdAt: at,
      createdBy: "t",
      updatedAt: at,
      updatedBy: "t",
      deletedAt: null,
      deletedBy: null,
      ...patch,
    } as never);
  };
  return {
    access,
    readyImage,
    createRoomType: new CreateRoomTypeUseCase({ roomTypes: access.roomTypes, ids }),
    updateRoomType: new UpdateRoomTypeUseCase({ roomTypes: access.roomTypes }),
    deleteRoomType: new DeleteRoomTypeUseCase({ roomTypes: access.roomTypes }),
    listRoomTypes: new ListRoomTypesUseCase({ roomTypes: access.roomTypes }),
    createFinish: new CreateFinishUseCase({ finishes: access.finishes, ids }),
    deleteFinish: new DeleteFinishUseCase({ finishes: access.finishes }),
    listFinishes: new ListFinishesUseCase({ finishes: access.finishes }),
    createCategory: new CreateCategoryUseCase({
      categories: access.categories,
      roomTypes: access.roomTypes,
      ids,
    }),
    stats: new CategoryStatsUseCase({ categories: access.categories }),
    createColor: new CreateColorUseCase({
      colors: access.colors,
      finishes: access.finishes,
      media: access.media,
      ids,
    }),
    updateColor: new UpdateColorUseCase({
      colors: access.colors,
      finishes: access.finishes,
      media: access.media,
    }),
    getColor: new GetColorUseCase({ colors: access.colors, media: access.media }),
  };
}

describe("room type", () => {
  it("membuat slug otomatis, menolak slug dobel, dan mengubah", async () => {
    const { createRoomType, updateRoomType } = setup();
    const created = await createRoomType.execute({ name: "Living Room" }, adminCtx("a-1"));
    expect(created).toMatchObject({ slug: "living-room", sortOrder: 0, createdBy: "admin:a-1" });
    await expect(
      createRoomType.execute({ name: "Living Room" }, adminCtx()),
    ).rejects.toBeInstanceOf(ConflictError);
    const updated = await updateRoomType.execute(
      { id: created.id, name: "Ruang Tamu", sortOrder: 2 },
      adminCtx(),
    );
    expect(updated).toMatchObject({ name: "Ruang Tamu", sortOrder: 2, slug: "living-room" });
    await expect(
      updateRoomType.execute({ id: "nope", name: "X" }, adminCtx()),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("tidak bisa dihapus selama dipakai kategori aktif", async () => {
    const { createRoomType, createCategory, deleteRoomType, access } = setup();
    const room = await createRoomType.execute({ name: "Bedroom" }, adminCtx());
    const category = await createCategory.execute(
      { roomTypeId: room.id, name: "Kasur", status: "draft" },
      adminCtx(),
    );
    await expect(deleteRoomType.execute({ id: room.id }, adminCtx())).rejects.toMatchObject({
      message: "room type is in use",
    });
    await access.categories.softDelete(category.id, { kind: "admin", id: "a" });
    expect(await deleteRoomType.execute({ id: room.id }, adminCtx())).toEqual({ id: room.id });
  });
});

describe("kategori + room type", () => {
  it("menolak room type yang tidak ada", async () => {
    const { createCategory } = setup();
    await expect(
      createCategory.execute({ roomTypeId: "x", name: "Sofa", status: "draft" }, adminCtx()),
    ).rejects.toMatchObject({ message: "room type not found" });
  });

  it("statistik: total, published, draft, jumlah room type yang punya kategori", async () => {
    const { createRoomType, createCategory, stats } = setup();
    const a = await createRoomType.execute({ name: "A room" }, adminCtx());
    const b = await createRoomType.execute({ name: "B room" }, adminCtx());
    await createCategory.execute({ roomTypeId: a.id, name: "K1", status: "published" }, adminCtx());
    await createCategory.execute({ roomTypeId: a.id, name: "K2", status: "draft" }, adminCtx());
    await createCategory.execute({ roomTypeId: b.id, name: "K3", status: "published" }, adminCtx());
    expect(await stats.execute()).toEqual({
      totalCategories: 3,
      publishedCategories: 2,
      draftCategories: 1,
      roomGroups: 2,
    });
  });
});

describe("finish", () => {
  it("nama unik dan tidak bisa dihapus saat dipakai warna", async () => {
    const { createFinish, deleteFinish, createColor, listFinishes } = setup();
    const finish = await createFinish.execute({ name: " Wood " }, adminCtx());
    expect(finish.name).toBe("Wood");
    await expect(createFinish.execute({ name: "Wood" }, adminCtx())).rejects.toBeInstanceOf(
      ConflictError,
    );
    await createColor.execute({ name: "Oak", hexCode: "#aa8855", finishId: finish.id }, adminCtx());
    await expect(deleteFinish.execute({ id: finish.id }, adminCtx())).rejects.toMatchObject({
      message: "finish is in use",
    });
    expect((await listFinishes.execute({ page: 1, limit: 10 })).total).toBe(1);
  });
});

describe("warna: finish, swatch, notes", () => {
  it("menyimpan finish, swatch (gambar ready), dan notes; get mengembalikan swatch", async () => {
    const { createFinish, createColor, getColor, readyImage } = setup();
    const finish = await createFinish.execute({ name: "Fabric" }, adminCtx());
    readyImage("m-1");
    const color = await createColor.execute(
      {
        name: "Navy",
        hexCode: "#001f3f",
        finishId: finish.id,
        swatchMediaId: "m-1",
        notes: " Linen ",
      },
      adminCtx(),
    );
    expect(color).toMatchObject({
      finish: { id: finish.id, name: "Fabric" },
      swatchMediaId: "m-1",
      notes: "Linen",
    });
    expect(color.swatch?.id).toBe("m-1");
    expect((await getColor.execute({ id: color.id })).swatch?.id).toBe("m-1");
  });

  it("menolak finish tak dikenal, swatch bukan gambar ready", async () => {
    const { createColor, updateColor, readyImage } = setup();
    await expect(
      createColor.execute({ name: "X1", hexCode: "#111111", finishId: "nope" }, adminCtx()),
    ).rejects.toMatchObject({ message: "finish not found" });
    readyImage("pending", { status: "pending" });
    readyImage("pdf", { type: "document", mimeType: "application/pdf" });
    for (const id of ["pending", "pdf", "missing"]) {
      await expect(
        createColor.execute({ name: `C-${id}`, hexCode: "#222222", swatchMediaId: id }, adminCtx()),
      ).rejects.toBeInstanceOf(BusinessRuleError);
    }
    const ok = await createColor.execute({ name: "Ok", hexCode: "#333333" }, adminCtx());
    await expect(
      updateColor.execute({ id: ok.id, swatchMediaId: "pdf" }, adminCtx()),
    ).rejects.toMatchObject({ message: "media must be a ready image" });
    const cleared = await updateColor.execute(
      { id: ok.id, finishId: null, notes: null },
      adminCtx(),
    );
    expect(cleared).toMatchObject({ finish: null, notes: null, swatch: null });
  });
});
