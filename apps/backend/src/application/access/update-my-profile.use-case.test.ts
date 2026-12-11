import { describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createFakeAccess } from "../../../tests/helpers/fake-access";
import { BusinessRuleError, NotFoundError } from "../../domain/shared/errors";
import { UpdateMyProfileUseCase } from "./update-my-profile.use-case";

function setup() {
  const access = createFakeAccess();
  const permissionIds = access.store.permissions
    .filter((p) => p.code === "product.read")
    .map((p) => p.id);
  const role = access.roles.seed({ name: "Staf", permissionIds });
  const admin = access.administrators.seed({
    name: "Budi",
    email: "budi@khena.local",
    roleId: role.id,
  });
  const update = new UpdateMyProfileUseCase({
    administrators: access.administrators,
    permissions: access.permissions,
    uow: access.uow,
  });
  return { access, role, admin, update };
}

describe("UpdateMyProfileUseCase", () => {
  it("mengubah nama di administrator dan akun login, dengan actor, lalu mengembalikan MeDto", async () => {
    const { access, role, admin, update } = setup();
    const me = await update.execute(
      { administratorId: admin.id, name: "Budi Santoso" },
      adminCtx(admin.id),
    );
    expect(me).toEqual({
      id: admin.id,
      name: "Budi Santoso",
      email: "budi@khena.local",
      role: { id: role.id, name: "Staf" },
      permissions: ["product.read"],
    });
    expect(admin).toMatchObject({ name: "Budi Santoso", updatedBy: `admin:${admin.id}` });
    expect(access.store.logins[0]).toMatchObject({
      name: "Budi Santoso",
      email: "budi@khena.local",
      passwordHash: "hashed:seed",
      sessions: 1,
    });
  });

  it("menolak administrator yang tidak ada", async () => {
    const { update } = setup();
    const error = await update
      .execute({ administratorId: "nope", name: "Baru" }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundError);
    expect((error as Error).message).toBe("administrator not found");
  });

  it("menolak administrator tanpa akun login dan tidak mengubah nama", async () => {
    const { admin, update } = setup();
    admin.authUserId = null;
    const error = await update
      .execute({ administratorId: admin.id, name: "Baru" }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("administrator has no login");
    expect(admin.name).toBe("Budi");
  });
});
