import type { AdministratorDto, MeDto, RoleDto } from "@khena/shared";
import type {
  AccessRepository,
  AdministratorInput,
  RoleInput,
} from "../../application/ports/access-repository.port";
import { getList, sendData } from "../http/api-client";

export class HttpAccessRepository implements AccessRepository {
  listRoles(query: { page: number; limit: number; search?: string }) {
    return getList<RoleDto>("/admin/roles", query);
  }
  createRole(input: RoleInput) {
    return sendData<RoleDto>("post", "/admin/roles", input);
  }
  updateRole(id: string, input: Partial<RoleInput>) {
    return sendData<RoleDto>("patch", `/admin/roles/${id}`, input);
  }
  async deleteRole(id: string) {
    await sendData<{ id: string }>("delete", `/admin/roles/${id}`);
  }
  listAdministrators(query: { page: number; limit: number; search?: string; roleId?: string }) {
    return getList<AdministratorDto>("/admin/administrators", query);
  }
  createAdministrator(input: AdministratorInput & { password: string }) {
    return sendData<AdministratorDto>("post", "/admin/administrators", input);
  }
  updateAdministrator(id: string, input: Partial<AdministratorInput>) {
    return sendData<AdministratorDto>("patch", `/admin/administrators/${id}`, input);
  }
  async deleteAdministrator(id: string) {
    await sendData<{ id: string }>("delete", `/admin/administrators/${id}`);
  }
  updateMyProfile(name: string) {
    return sendData<MeDto>("patch", "/admin/profile", { name });
  }
}
