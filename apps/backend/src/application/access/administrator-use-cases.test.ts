import { describe, expect, it } from "bun:test";
import { FakePasswordHasher } from "../../../tests/fakes/fake-password-hasher";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createFakeAccess } from "../../../tests/helpers/fake-access";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import { CreateAdministratorUseCase } from "./create-administrator.use-case";
import { DeleteAdministratorUseCase } from "./delete-administrator.use-case";
import { GetAdministratorUseCase } from "./get-administrator.use-case";
import { ListAdministratorsUseCase } from "./list-administrators.use-case";
import { UpdateAdministratorUseCase } from "./update-administrator.use-case";

function setup() {
  const access = createFakeAccess();
  const role = access.roles.seed({ name: "Staf" });
  const deps = {
    administrators: access.administrators,
    roles: access.roles,
    hasher: new FakePasswordHasher(),
    uow: access.uow,
  };
  return {
    access,
    role,
    create: new CreateAdministratorUseCase(deps),
    update: new UpdateAdministratorUseCase(deps),
    remove: new DeleteAdministratorUseCase({
      administrators: access.administrators,
      uow: access.uow,
    }),
    get: new GetAdministratorUseCase({ administrators: access.administrators }),
    list: new ListAdministratorsUseCase({ administrators: access.administrators }),
  };
}

describe("CreateAdministratorUseCase", () => {
  it("membuat akun login dan administrator dengan email lowercase, password di-hash, dan actor", async () => {
    const { create, access, role } = setup();
    const dto = await create.execute(
      { name: "Budi", email: "  Budi@Khena.LOCAL ", password: "rahasia123", roleId: role.id },
      adminCtx("a-1"),
    );
    expect(dto).toMatchObject({
      name: "Budi",
      email: "budi@khena.local",
      role: { id: role.id, name: "Staf" },
      createdBy: "admin:a-1",
      updatedBy: "admin:a-1",
    });
    expect(access.store.logins).toEqual([
      {
        id: expect.any(String),
        name: "Budi",
        email: "budi@khena.local",
        passwordHash: "hashed:rahasia123",
        sessions: 0,
      },
    ]);
    expect(access.store.administrators[0]?.authUserId).toBe(access.store.logins[0]?.id ?? "x");
    expect(JSON.stringify(dto)).not.toContain("hashed");
  });

  it("menolak email yang sudah dipakai (tanpa membedakan huruf besar/kecil)", async () => {
    const { create, access, role } = setup();
    access.administrators.seed({ name: "Lama", email: "budi@khena.local", roleId: role.id });
    const error = await create
      .execute(
        { name: "Budi", email: "BUDI@khena.local", password: "rahasia123", roleId: role.id },
        adminCtx(),
      )
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as Error).message).toBe("email already exists");
  });

  it("menolak role yang tidak ada tanpa membuat akun login", async () => {
    const { create, access } = setup();
    const error = await create
      .execute(
        { name: "Budi", email: "b@khena.local", password: "rahasia123", roleId: "nope" },
        adminCtx(),
      )
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    expect((error as Error).message).toBe("role not found");
    expect(access.store.logins).toHaveLength(0);
  });

  it("boleh memakai email admin yang sudah dihapus", async () => {
    const { create, access, role } = setup();
    const old = access.administrators.seed({
      name: "Lama",
      email: "budi@khena.local",
      roleId: role.id,
    });
    old.deletedBy = "admin:x";
    const dto = await create.execute(
      { name: "Baru", email: "budi@khena.local", password: "rahasia123", roleId: role.id },
      adminCtx(),
    );
    expect(dto.name).toBe("Baru");
  });
});

describe("UpdateAdministratorUseCase", () => {
  it("mengubah nama dan email dan menyalinnya ke akun login", async () => {
    const { update, access, role } = setup();
    const admin = access.administrators.seed({
      name: "Budi",
      email: "budi@khena.local",
      roleId: role.id,
    });
    const dto = await update.execute(
      { id: admin.id, name: "Budi S", email: "Budi.S@Khena.local" },
      adminCtx("a-2"),
    );
    expect(dto).toMatchObject({
      name: "Budi S",
      email: "budi.s@khena.local",
      updatedBy: "admin:a-2",
    });
    expect(access.store.logins[0]).toMatchObject({ name: "Budi S", email: "budi.s@khena.local" });
  });

  it("mengganti password dan memutus semua sesi", async () => {
    const { update, access, role } = setup();
    const admin = access.administrators.seed({
      name: "Budi",
      email: "budi@khena.local",
      roleId: role.id,
    });
    expect(access.store.logins[0]?.sessions).toBe(1);
    await update.execute({ id: admin.id, password: "baru12345" }, adminCtx());
    expect(access.store.logins[0]).toMatchObject({ passwordHash: "hashed:baru12345", sessions: 0 });
  });

  it("tidak memutus sesi kalau password tidak diganti", async () => {
    const { update, access, role } = setup();
    const admin = access.administrators.seed({
      name: "Budi",
      email: "budi@khena.local",
      roleId: role.id,
    });
    await update.execute({ id: admin.id, name: "Budi 2" }, adminCtx());
    expect(access.store.logins[0]?.sessions).toBe(1);
  });

  it("mengganti role dan mengembalikan nama role baru", async () => {
    const { update, access, role } = setup();
    const admin = access.administrators.seed({
      name: "Budi",
      email: "budi@khena.local",
      roleId: role.id,
    });
    const manajer = access.roles.seed({ name: "Manajer" });
    const dto = await update.execute({ id: admin.id, roleId: manajer.id }, adminCtx());
    expect(dto.role).toEqual({ id: manajer.id, name: "Manajer" });
  });

  it("menolak admin yang tidak ada, tanpa login, email dipakai orang lain, dan role tidak ada", async () => {
    const { update, access, role } = setup();
    await expect(update.execute({ id: "nope", name: "X" }, adminCtx())).rejects.toBeInstanceOf(
      NotFoundError,
    );

    const admin = access.administrators.seed({
      name: "Budi",
      email: "budi@khena.local",
      roleId: role.id,
    });
    access.administrators.seed({ name: "Ani", email: "ani@khena.local", roleId: role.id });
    const error = await update
      .execute({ id: admin.id, email: "ANI@khena.local" }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as Error).message).toBe("email already exists");

    await expect(update.execute({ id: admin.id, roleId: "nope" }, adminCtx())).rejects.toThrow(
      "role not found",
    );

    const orphan = access.administrators.seed({
      name: "Yatim",
      email: "y@khena.local",
      roleId: role.id,
    });
    orphan.authUserId = null;
    const orphanError = await update
      .execute({ id: orphan.id, name: "Z" }, adminCtx())
      .catch((e: unknown) => e);
    expect(orphanError).toBeInstanceOf(BusinessRuleError);
    expect((orphanError as Error).message).toBe("administrator has no login");
  });

  it("menerima email yang sama dengan miliknya sendiri", async () => {
    const { update, access, role } = setup();
    const admin = access.administrators.seed({
      name: "Budi",
      email: "budi@khena.local",
      roleId: role.id,
    });
    expect(
      (await update.execute({ id: admin.id, email: "BUDI@khena.local" }, adminCtx())).email,
    ).toBe("budi@khena.local");
  });
});

describe("DeleteAdministratorUseCase", () => {
  it("men-soft delete administrator dan menghapus akun login permanen", async () => {
    const { remove, access, role } = setup();
    const admin = access.administrators.seed({
      name: "Budi",
      email: "budi@khena.local",
      roleId: role.id,
    });
    expect(await remove.execute({ id: admin.id }, adminCtx("a-9"))).toEqual({ id: admin.id });
    expect(admin.deletedBy).toBe("admin:a-9");
    expect(admin.authUserId).toBeNull();
    expect(access.store.logins).toHaveLength(0);
  });

  it("menolak menghapus akun sendiri", async () => {
    const { remove, access, role } = setup();
    const admin = access.administrators.seed({
      name: "Budi",
      email: "budi@khena.local",
      roleId: role.id,
    });
    const error = await remove
      .execute({ id: admin.id }, adminCtx(admin.id))
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("cannot delete your own account");
    expect(admin.deletedBy).toBeNull();
  });

  it("menolak admin yang tidak ada", async () => {
    const { remove } = setup();
    await expect(remove.execute({ id: "nope" }, adminCtx())).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("GetAdministratorUseCase dan ListAdministratorsUseCase", () => {
  it("get mengembalikan DTO dan melempar NotFoundError", async () => {
    const { get, access, role } = setup();
    const admin = access.administrators.seed({
      name: "Budi",
      email: "budi@khena.local",
      roleId: role.id,
    });
    expect((await get.execute({ id: admin.id })).email).toBe("budi@khena.local");
    await expect(get.execute({ id: "nope" })).rejects.toThrow("administrator not found");
  });

  it("list mendukung search nama/email, filter role, pagination, dan mengecualikan yang terhapus", async () => {
    const { list, access, role } = setup();
    const manajer = access.roles.seed({ name: "Manajer" });
    access.administrators.seed({ name: "Budi", email: "budi@khena.local", roleId: role.id });
    access.administrators.seed({ name: "Ani", email: "ani@khena.local", roleId: manajer.id });
    access.administrators.seed({
      name: "Cici",
      email: "cici@khena.local",
      roleId: role.id,
    }).deletedBy = "admin:x";
    const all = await list.execute({ page: 1, limit: 1 });
    expect(all.total).toBe(2);
    expect(all.items.map((a) => a.name)).toEqual(["Ani"]);
    expect(
      (await list.execute({ page: 1, limit: 10, search: "BUD" })).items.map((a) => a.name),
    ).toEqual(["Budi"]);
    expect(
      (await list.execute({ page: 1, limit: 10, roleId: manajer.id })).items.map((a) => a.name),
    ).toEqual(["Ani"]);
  });
});
