import { describe, expect, it } from "bun:test";
import { FakeSessionReader } from "../../../tests/fakes/fake-session-reader";
import { createFakeAccess } from "../../../tests/helpers/fake-access";
import type { AdminAuthSession } from "../ports/auth-session.port";
import { AdminSessionResolver } from "./admin-session.resolver";

function setup() {
  const access = createFakeAccess();
  const read = access.store.permissions.filter((p) => p.code === "product.read").map((p) => p.id);
  const role = access.roles.seed({ name: "Staf", permissionIds: read });
  const admin = access.administrators.seed({
    name: "Budi",
    email: "budi@khena.local",
    roleId: role.id,
  });
  const sessions = new FakeSessionReader<AdminAuthSession>();
  const resolver = new AdminSessionResolver({
    sessions,
    administrators: access.administrators,
    permissions: access.permissions,
  });
  return { resolver, sessions, admin, role, access };
}

describe("AdminSessionResolver", () => {
  it("mengembalikan null kalau tidak ada sesi", async () => {
    const { resolver } = setup();
    expect(await resolver.resolve(new Headers())).toBeNull();
  });

  it("mengembalikan null kalau sesi valid tapi tidak ada administrator aktif yang tertaut", async () => {
    const { resolver, sessions } = setup();
    sessions.session = { sessionId: "s-1", authUserId: "login-tidak-ada" };
    expect(await resolver.resolve(new Headers())).toBeNull();
  });

  it("mengembalikan null kalau administrator sudah di-soft delete", async () => {
    const { resolver, sessions, admin } = setup();
    sessions.session = { sessionId: "s-1", authUserId: admin.authUserId ?? "" };
    admin.deletedBy = "admin:x";
    expect(await resolver.resolve(new Headers())).toBeNull();
  });

  it("mengembalikan sesi, administrator, dan permission role-nya", async () => {
    const { resolver, sessions, admin, role } = setup();
    sessions.session = { sessionId: "s-1", authUserId: admin.authUserId ?? "" };
    const current = await resolver.resolve(new Headers());
    expect(current?.sessionId).toBe("s-1");
    expect(current?.administrator.id).toBe(admin.id);
    expect(current?.administrator.role).toEqual({ id: role.id, name: "Staf" });
    expect(current?.permissions).toEqual(["product.read"]);
  });
});
