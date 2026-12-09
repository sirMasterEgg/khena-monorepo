import { ALL_PERMISSION_CODES } from "@khena/shared";
import type { Repositories } from "../../src/application/ports/unit-of-work.port";
import { FakeUnitOfWork } from "../fakes/fake-unit-of-work";
import { InMemoryAccessStore } from "../fakes/in-memory-access-store";
import { InMemoryAdminLoginRepository } from "../fakes/in-memory-admin-login.repository";
import { InMemoryAdministratorRepository } from "../fakes/in-memory-administrator.repository";
import { InMemoryCatalogStore } from "../fakes/in-memory-catalog-store";
import { InMemoryCategoryRepository } from "../fakes/in-memory-category.repository";
import { InMemoryColorRepository } from "../fakes/in-memory-color.repository";
import { InMemoryPermissionRepository } from "../fakes/in-memory-permission.repository";
import { InMemoryRoleRepository } from "../fakes/in-memory-role.repository";

/** Satu set fake repository (akses + katalog) yang berbagi data, plus UnitOfWork-nya. */
export function createFakeAccess(options: { syncedPermissions?: boolean } = {}) {
  const store = new InMemoryAccessStore();
  const administrators = new InMemoryAdministratorRepository(store);
  const roles = new InMemoryRoleRepository(store);
  const permissions = new InMemoryPermissionRepository(store);
  const adminLogins = new InMemoryAdminLoginRepository(store);
  const catalogStore = new InMemoryCatalogStore();
  const categories = new InMemoryCategoryRepository(catalogStore);
  const colors = new InMemoryColorRepository(catalogStore);
  const repos: Repositories = {
    administrators,
    roles,
    permissions,
    adminLogins,
    userAccounts: { isPhoneTaken: async () => false },
    categories,
    colors,
  };
  if (options.syncedPermissions ?? true) {
    for (const code of ALL_PERMISSION_CODES) {
      const [module = "", action = ""] = code.split(".");
      store.permissions.push({
        id: store.nextId("perm"),
        code,
        module,
        action,
        createdBy: "system",
        updatedBy: "system",
        deletedBy: null,
      });
    }
  }
  return {
    store,
    catalogStore,
    repos,
    uow: new FakeUnitOfWork(repos),
    administrators,
    roles,
    permissions,
    adminLogins,
    categories,
    colors,
  };
}
