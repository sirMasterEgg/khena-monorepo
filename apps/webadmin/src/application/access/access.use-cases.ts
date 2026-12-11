import type {
  AccessRepository,
  AdministratorInput,
  RoleInput,
} from "../ports/access-repository.port";
import type { AuthGateway } from "../ports/auth-gateway.port";

export const listRoles = (
  repo: AccessRepository,
  query: { page: number; limit: number; search?: string },
) => repo.listRoles({ ...query, search: query.search?.trim() || undefined });

const cleanRole = (input: RoleInput): RoleInput => ({
  name: input.name.trim(),
  description: input.description?.trim() || null,
  permissions: [...new Set(input.permissions)],
});

export const createRole = (repo: AccessRepository, input: RoleInput) =>
  repo.createRole(cleanRole(input));
export const updateRole = (repo: AccessRepository, id: string, input: RoleInput) =>
  repo.updateRole(id, cleanRole(input));
export const deleteRole = (repo: AccessRepository, id: string) => repo.deleteRole(id);

export const listAdministrators = (
  repo: AccessRepository,
  query: { page: number; limit: number; search?: string; roleId?: string },
) => repo.listAdministrators({ ...query, search: query.search?.trim() || undefined });

export const createAdministrator = (
  repo: AccessRepository,
  input: AdministratorInput & { password: string },
) =>
  repo.createAdministrator({
    ...input,
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
  });

/** Password kosong = tidak diubah (field tidak dikirim). */
export const updateAdministrator = (
  repo: AccessRepository,
  id: string,
  input: AdministratorInput,
) =>
  repo.updateAdministrator(id, {
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    roleId: input.roleId,
    ...(input.password ? { password: input.password } : {}),
  });

export const deleteAdministrator = (repo: AccessRepository, id: string) =>
  repo.deleteAdministrator(id);

export const updateMyProfile = (repo: AccessRepository, name: string) =>
  repo.updateMyProfile(name.trim());

export const changePassword = (
  gateway: AuthGateway,
  input: { currentPassword: string; newPassword: string; revokeOtherSessions: boolean },
) => gateway.changePassword(input);
