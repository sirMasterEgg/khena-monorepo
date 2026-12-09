import { ALL_PERMISSION_CODES } from "@khena/shared";
import type { Repositories } from "../../src/application/ports/unit-of-work.port";
import { FakeUnitOfWork } from "../fakes/fake-unit-of-work";
import { InMemoryAccessStore } from "../fakes/in-memory-access-store";
import { InMemoryAdminLoginRepository } from "../fakes/in-memory-admin-login.repository";
import { InMemoryAdministratorRepository } from "../fakes/in-memory-administrator.repository";
import { InMemoryPermissionRepository } from "../fakes/in-memory-permission.repository";
import { InMemoryRoleRepository } from "../fakes/in-memory-role.repository";

/** Satu set fake repository modul akses yang berbagi data, plus UnitOfWork-nya. */
export function createFakeAccess(options: { syncedPermissions?: boolean } = {}) {
  const store = new InMemoryAccessStore();
  const administrators = new InMemoryAdministratorRepository(store);
  const roles = new InMemoryRoleRepository(store);
  const permissions = new InMemoryPermissionRepository(store);
  const adminLogins = new InMemoryAdminLoginRepository(store);
  const repos: Repositories = {
    administrators,
    roles,
    permissions,
    adminLogins,
    userAccounts: { isPhoneTaken: async () => false },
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
    repos,
    uow: new FakeUnitOfWork(repos),
    administrators,
    roles,
    permissions,
    adminLogins,
  };
}
