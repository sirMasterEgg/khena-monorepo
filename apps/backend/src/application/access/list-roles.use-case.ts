import type { RoleDto } from "@khena/shared";
import type { RoleListQuery, RoleRepository } from "../../domain/access/role.repository";
import type { Paginated } from "../../domain/shared/pagination";
import type { UseCase } from "../shared/use-case";
import { toRoleDto } from "./access.mappers";

export class ListRolesUseCase implements UseCase<RoleListQuery, Paginated<RoleDto>> {
  readonly name = "access.role.list";

  constructor(private readonly deps: { roles: RoleRepository }) {}

  async execute(input: RoleListQuery): Promise<Paginated<RoleDto>> {
    const result = await this.deps.roles.list(input);
    return { ...result, items: result.items.map(toRoleDto) };
  }
}
