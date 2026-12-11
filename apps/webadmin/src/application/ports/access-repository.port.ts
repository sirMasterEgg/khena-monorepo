import type { AdministratorDto, ListEnvelope, MeDto, RoleDto } from "@khena/shared";

export interface RoleInput {
  name: string;
  description: string | null;
  permissions: string[];
}

export interface AdministratorInput {
  name: string;
  email: string;
  password?: string;
  roleId: string;
}

export interface AccessRepository {
  listRoles(query: {
    page: number;
    limit: number;
    search?: string;
  }): Promise<ListEnvelope<RoleDto>>;
  createRole(input: RoleInput): Promise<RoleDto>;
  updateRole(id: string, input: Partial<RoleInput>): Promise<RoleDto>;
  deleteRole(id: string): Promise<void>;
  listAdministrators(query: {
    page: number;
    limit: number;
    search?: string;
    roleId?: string;
  }): Promise<ListEnvelope<AdministratorDto>>;
  createAdministrator(input: AdministratorInput & { password: string }): Promise<AdministratorDto>;
  updateAdministrator(id: string, input: Partial<AdministratorInput>): Promise<AdministratorDto>;
  deleteAdministrator(id: string): Promise<void>;
  /** Ubah nama admin yang sedang login; hasilnya sama dengan getMe. */
  updateMyProfile(name: string): Promise<MeDto>;
}
