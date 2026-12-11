import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  changePassword,
  createAdministrator,
  createRole,
  deleteAdministrator,
  deleteRole,
  listAdministrators,
  listRoles,
  updateAdministrator,
  updateMyProfile,
  updateRole,
} from "../../application/access/access.use-cases";
import type { AdministratorInput, RoleInput } from "../../application/ports/access-repository.port";
import { container } from "../../container";
import { useSession } from "../stores/session.store";

export const accessKeys = {
  roles: ["roles"] as const,
  administrators: ["administrators"] as const,
};
type Query = { page: number; limit: number; search?: string };

type ListOptions = { enabled?: boolean };

export const useRoles = (query: Query, options: ListOptions = {}) =>
  useQuery({
    queryKey: [...accessKeys.roles, query],
    queryFn: () => listRoles(container.access, query),
    placeholderData: keepPreviousData,
    enabled: options.enabled,
  });
export const useAdministrators = (query: Query & { roleId?: string }, options: ListOptions = {}) =>
  useQuery({
    queryKey: [...accessKeys.administrators, query],
    queryFn: () => listAdministrators(container.access, query),
    placeholderData: keepPreviousData,
    enabled: options.enabled,
  });

function useAccessMutation<TVars, TData>(
  action: string,
  key: readonly string[],
  fn: (vars: TVars) => Promise<TData>,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    meta: { action },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
}

export const useCreateRole = () =>
  useAccessMutation("access.role.create", accessKeys.roles, (input: RoleInput) =>
    createRole(container.access, input),
  );
export const useUpdateRole = () =>
  useAccessMutation("access.role.update", accessKeys.roles, (v: { id: string; input: RoleInput }) =>
    updateRole(container.access, v.id, v.input),
  );
export const useDeleteRole = () =>
  useAccessMutation("access.role.delete", accessKeys.roles, (id: string) =>
    deleteRole(container.access, id),
  );
export const useCreateAdministrator = () =>
  useAccessMutation(
    "access.administrator.create",
    accessKeys.administrators,
    (input: AdministratorInput & { password: string }) =>
      createAdministrator(container.access, input),
  );
export const useUpdateAdministrator = () =>
  useAccessMutation(
    "access.administrator.update",
    accessKeys.administrators,
    (v: { id: string; input: AdministratorInput }) =>
      updateAdministrator(container.access, v.id, v.input),
  );
export const useDeleteAdministrator = () =>
  useAccessMutation("access.administrator.delete", accessKeys.administrators, (id: string) =>
    deleteAdministrator(container.access, id),
  );

export function useUpdateMyProfile() {
  const qc = useQueryClient();
  const setMe = useSession((state) => state.setMe);
  return useMutation({
    mutationFn: (name: string) => updateMyProfile(container.access, name),
    meta: { action: "access.profile.update" },
    onSuccess: (me) => {
      // Nama di header langsung berubah; daftar Users dimuat ulang.
      setMe(me);
      return qc.invalidateQueries({ queryKey: accessKeys.administrators });
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: {
      currentPassword: string;
      newPassword: string;
      revokeOtherSessions: boolean;
    }) => changePassword(container.auth, input),
    meta: { action: "auth.change_password" },
  });
}
