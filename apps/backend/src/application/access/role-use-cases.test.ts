import { describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createFakeAccess } from "../../../tests/helpers/fake-access";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import { CreateRoleUseCase } from "./create-role.use-case";
import { DeleteRoleUseCase } from "./delete-role.use-case";
import { GetRoleUseCase } from "./get-role.use-case";
import { ListRolesUseCase } from "./list-roles.use-case";
import { UpdateRoleUseCase } from "./update-role.use-case";

function setup() {
  const access = createFakeAccess();
  const deps = { roles: access.roles, permissions: access.permissions, uow: access.uow };
  return {
    access,
    create: new CreateRoleUseCase(deps),
    update: new UpdateRoleUseCase(deps),
    remove: new DeleteRoleUseCase({
      roles: access.roles,
      administrators: access.administrators,
      uow: access.uow,
    }),
    get: new GetRoleUseCase({ roles: access.roles }),
    list: new ListRolesUseCase({ roles: access.roles }),
  };
}

describe("CreateRoleUseCase", () => {
  it("membuat role beserta permission-nya dan mencatat actor", async () => {
    const { create, access } = setup();
    const dto = await create.execute(
      {
        name: " Staf Gudang ",
        description: "Mengelola stok",
        permissions: ["stock.read", "product.read", "stock.read"],
      },
      adminCtx("admin-7"),
    );
    expect(dto).toMatchObject({
      name: "Staf Gudang",
      description: "Mengelola stok",
      isSystem: false,
      permissions: ["product.read", "stock.read"],
      createdBy: "admin:admin-7",
      updatedBy: "admin:admin-7",
    });
    const links = access.store.rolePermissions.filter((rp) => rp.deletedBy === null);
    expect(links).toHaveLength(2);
    expect(links.every((rp) => rp.createdBy === "admin:admin-7")).toBe(true);
  });

  it("menolak nama yang sudah dipakai tanpa membedakan huruf besar/kecil", async () => {
    const { create, access } = setup();
    access.roles.seed({ name: "Owner" });
    const error = await create
      .execute({ name: "owner", permissions: [] }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as Error).message).toBe("role name already exists");
  });

  it("boleh memakai ulang nama role yang sudah dihapus", async () => {
    const { create, access } = setup();
    const old = access.roles.seed({ name: "Staf" });
    old.deletedBy = "admin:x";
    expect((await create.execute({ name: "Staf", permissions: [] }, adminCtx())).name).toBe("Staf");
  });

  it("menolak kode permission yang tidak dikenal", async () => {
    const { create } = setup();
    const error = await create
      .execute({ name: "Baru", permissions: ["product.read", "product.fly"] }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("unknown permission: product.fly");
  });

  it("menolak permission yang ada di registry tapi belum tersinkron ke DB", async () => {
    const access = createFakeAccess({ syncedPermissions: false });
    const useCase = new CreateRoleUseCase({
      roles: access.roles,
      permissions: access.permissions,
      uow: access.uow,
    });
    await expect(
      useCase.execute({ name: "Baru", permissions: ["product.read"] }, adminCtx()),
    ).rejects.toThrow("unknown permission: product.read");
    expect(access.store.roles).toHaveLength(0);
  });

  it("menolak nama kosong", async () => {
    const { create } = setup();
    await expect(create.execute({ name: "   ", permissions: [] }, adminCtx())).rejects.toThrow(
      "invalid role name",
    );
  });
});

describe("UpdateRoleUseCase", () => {
  it("mengubah nama, deskripsi, dan mengganti permission (yang dicabut di-soft delete)", async () => {
    const { create, update, access } = setup();
    const role = await create.execute(
      { name: "Staf", permissions: ["product.read", "stock.read"] },
      adminCtx("a-1"),
    );
    const dto = await update.execute(
      {
        id: role.id,
        name: "Staf Senior",
        description: "Baru",
        permissions: ["stock.read", "order.read"],
      },
      adminCtx("a-2"),
    );
    expect(dto).toMatchObject({
      name: "Staf Senior",
      description: "Baru",
      permissions: ["order.read", "stock.read"],
      createdBy: "admin:a-1",
      updatedBy: "admin:a-2",
    });
    const revoked = access.store.rolePermissions.filter((rp) => rp.deletedBy !== null);
    expect(revoked).toHaveLength(1);
    expect(revoked[0]?.deletedBy).toBe("admin:a-2");
  });

  it("tidak menyentuh permission kalau tidak dikirim", async () => {
    const { create, update } = setup();
    const role = await create.execute({ name: "Staf", permissions: ["product.read"] }, adminCtx());
    const dto = await update.execute({ id: role.id, description: null }, adminCtx());
    expect(dto.permissions).toEqual(["product.read"]);
  });

  it("menerima nama yang sama dengan nama role itu sendiri", async () => {
    const { create, update } = setup();
    const role = await create.execute({ name: "Staf", permissions: [] }, adminCtx());
    expect((await update.execute({ id: role.id, name: "STAF" }, adminCtx())).name).toBe("STAF");
  });

  it("menolak role yang tidak ada", async () => {
    const { update } = setup();
    await expect(update.execute({ id: "nope", name: "X" }, adminCtx())).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("menolak mengubah role sistem", async () => {
    const { update, access } = setup();
    const owner = access.roles.seed({ name: "Owner", isSystem: true });
    await expect(update.execute({ id: owner.id, name: "X" }, adminCtx())).rejects.toThrow(
      "system role cannot be modified",
    );
  });

  it("menolak nama yang dipakai role lain dan nama kosong", async () => {
    const { create, update } = setup();
    await create.execute({ name: "Satu", permissions: [] }, adminCtx());
    const dua = await create.execute({ name: "Dua", permissions: [] }, adminCtx());
    await expect(update.execute({ id: dua.id, name: "satu" }, adminCtx())).rejects.toBeInstanceOf(
      ConflictError,
    );
    await expect(update.execute({ id: dua.id, name: " " }, adminCtx())).rejects.toBeInstanceOf(
      BusinessRuleError,
    );
  });

  it("menolak permission tidak dikenal", async () => {
    const { create, update } = setup();
    const role = await create.execute({ name: "Staf", permissions: [] }, adminCtx());
    await expect(update.execute({ id: role.id, permissions: ["x.y"] }, adminCtx())).rejects.toThrow(
      "unknown permission: x.y",
    );
  });
});

describe("DeleteRoleUseCase", () => {
  it("men-soft delete role beserta relasi permission-nya dengan actor", async () => {
    const { create, remove, access } = setup();
    const role = await create.execute({ name: "Staf", permissions: ["product.read"] }, adminCtx());
    expect(await remove.execute({ id: role.id }, adminCtx("a-9"))).toEqual({ id: role.id });
    expect(access.store.roles[0]?.deletedBy).toBe("admin:a-9");
    expect(access.store.rolePermissions.every((rp) => rp.deletedBy === "admin:a-9")).toBe(true);
  });

  it("menolak role yang tidak ada, role sistem, dan role yang masih dipakai admin aktif", async () => {
    const { remove, access } = setup();
    await expect(remove.execute({ id: "nope" }, adminCtx())).rejects.toBeInstanceOf(NotFoundError);

    const owner = access.roles.seed({ name: "Owner", isSystem: true });
    await expect(remove.execute({ id: owner.id }, adminCtx())).rejects.toThrow(
      "system role cannot be modified",
    );

    const staf = access.roles.seed({ name: "Staf" });
    access.administrators.seed({ name: "Budi", email: "b@khena.local", roleId: staf.id });
    const error = await remove.execute({ id: staf.id }, adminCtx()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as Error).message).toBe("role is in use");
    expect(access.store.roles.find((r) => r.id === staf.id)?.deletedBy).toBeNull();
  });
});

describe("GetRoleUseCase dan ListRolesUseCase", () => {
  it("get mengembalikan RoleDto dan melempar NotFoundError", async () => {
    const { get, create } = setup();
    const role = await create.execute({ name: "Staf", permissions: ["product.read"] }, adminCtx());
    expect((await get.execute({ id: role.id })).permissions).toEqual(["product.read"]);
    const error = await get.execute({ id: "nope" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    expect((error as Error).message).toBe("role not found");
  });

  it("list mendukung search dan pagination, dan mengecualikan role terhapus", async () => {
    const { list, create, access } = setup();
    for (const name of ["Alpha", "Beta", "Gamma"])
      await create.execute({ name, permissions: [] }, adminCtx());
    const gone = access.roles.seed({ name: "Delta" });
    gone.deletedBy = "admin:x";
    const all = await list.execute({ page: 1, limit: 2 });
    expect(all.total).toBe(3);
    expect(all.items.map((r) => r.name)).toEqual(["Alpha", "Beta"]);
    expect(
      (await list.execute({ page: 1, limit: 10, search: "mm" })).items.map((r) => r.name),
    ).toEqual(["Gamma"]);
  });
});
