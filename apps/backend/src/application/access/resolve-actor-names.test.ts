import { describe, expect, it } from "bun:test";
import { createFakeAccess } from "../../../tests/helpers/fake-access";
import { resolveActorNames } from "./resolve-actor-names";

function setup() {
  const access = createFakeAccess();
  const role = access.roles.seed({ name: "Kasir" });
  const admin = access.administrators.seed({
    name: "Rina Admin",
    email: "rina@khena.local",
    roleId: role.id,
  });
  const requested: string[][] = [];
  const deps = {
    administrators: access.administrators,
    userAccounts: {
      findByIds: async (ids: string[]) => {
        requested.push(ids);
        return [
          { id: "u-1", name: "Budi", email: "budi@example.com" },
          { id: "u-2", name: "  ", email: "tanpa.nama@example.com" },
        ].filter((u) => ids.includes(u.id));
      },
    },
  };
  return { access, admin, deps, requested };
}

describe("resolveActorNames", () => {
  it("menerjemahkan tiap tipe actor", async () => {
    const { admin, deps } = setup();
    const names = await resolveActorNames(deps, [
      `admin:${admin.id}`,
      "user:u-1",
      "user:u-2",
      "guest:tamu@example.com",
      "system",
      "midtrans",
    ]);
    expect(Object.fromEntries(names)).toEqual({
      [`admin:${admin.id}`]: "Rina Admin",
      "user:u-1": "Budi",
      "user:u-2": "tanpa.nama@example.com",
      "guest:tamu@example.com": "tamu@example.com",
      system: "System",
      midtrans: "Midtrans",
    });
  });

  it("actor tidak ditemukan atau tidak dikenal tetap string aslinya", async () => {
    const { access, admin, deps } = setup();
    await access.administrators.softDelete(admin.id, { kind: "system" });
    const actors = [`admin:${admin.id}`, "user:tidak-ada", "lainnya"];
    const names = await resolveActorNames(deps, actors);
    expect([...names.values()]).toEqual(actors);
  });

  it("membaca nama sekaligus tanpa id ganda", async () => {
    const { deps, requested } = setup();
    await resolveActorNames(deps, ["user:u-1", "user:u-1", "user:u-2"]);
    expect(requested).toEqual([["u-1", "u-2"]]);
  });
});
