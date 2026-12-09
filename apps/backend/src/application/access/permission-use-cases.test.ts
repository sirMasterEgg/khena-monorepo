import { describe, expect, it } from "bun:test";
import { ALL_PERMISSION_CODES } from "@khena/shared";
import { systemCtx } from "../../../tests/helpers/contexts";
import { createFakeAccess } from "../../../tests/helpers/fake-access";
import { ListPermissionsUseCase } from "./list-permissions.use-case";
import { SyncPermissionsUseCase } from "./sync-permissions.use-case";

describe("SyncPermissionsUseCase", () => {
  it("menambahkan semua permission dari registry dengan actor system", async () => {
    const access = createFakeAccess({ syncedPermissions: false });
    const useCase = new SyncPermissionsUseCase({ permissions: access.permissions });
    expect(await useCase.execute(undefined, systemCtx)).toEqual({
      inserted: ALL_PERMISSION_CODES.length,
    });
    expect(access.store.permissions).toHaveLength(ALL_PERMISSION_CODES.length);
    expect(access.store.permissions.every((p) => p.createdBy === "system")).toBe(true);
    const product = access.store.permissions.find((p) => p.code === "product.create");
    expect(product).toMatchObject({ module: "product", action: "create" });
  });

  it("hanya menambahkan yang belum ada (idempoten)", async () => {
    const access = createFakeAccess({ syncedPermissions: false });
    const useCase = new SyncPermissionsUseCase({ permissions: access.permissions });
    await useCase.execute(undefined, systemCtx);
    expect(await useCase.execute(undefined, systemCtx)).toEqual({ inserted: 0 });

    access.store.permissions.splice(0, 2);
    expect(await useCase.execute(undefined, systemCtx)).toEqual({ inserted: 2 });
  });

  it("tidak menghapus permission yang tidak ada di registry", async () => {
    const access = createFakeAccess({ syncedPermissions: false });
    access.store.permissions.push({
      id: "legacy",
      code: "legacy.thing" as never,
      module: "legacy",
      action: "thing",
      createdBy: "system",
      updatedBy: "system",
      deletedBy: null,
    });
    await new SyncPermissionsUseCase({ permissions: access.permissions }).execute(
      undefined,
      systemCtx,
    );
    const legacy = access.store.permissions.find((p) => p.id === "legacy");
    expect(legacy?.deletedBy).toBeNull();
  });
});

describe("ListPermissionsUseCase", () => {
  it("mengembalikan permission terurut berdasarkan code dengan pagination", async () => {
    const access = createFakeAccess();
    const useCase = new ListPermissionsUseCase({ permissions: access.permissions });
    const result = await useCase.execute({ page: 1, limit: 3 });
    expect(result.total).toBe(ALL_PERMISSION_CODES.length);
    expect(result.items).toHaveLength(3);
    expect(result.items.map((p) => p.code)).toEqual([...result.items.map((p) => p.code)].sort());
    expect(Object.keys(result.items[0] ?? {}).sort()).toEqual(["action", "code", "module"]);
  });
});
