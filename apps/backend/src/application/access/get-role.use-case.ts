import type { RoleDto } from "@khena/shared";
import type { RoleRepository } from "../../domain/access/role.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { UseCase } from "../shared/use-case";
import { toRoleDto } from "./access.mappers";

export class GetRoleUseCase implements UseCase<{ id: string }, RoleDto> {
  readonly name = "access.role.get";

  constructor(private readonly deps: { roles: RoleRepository }) {}

  async execute(input: { id: string }): Promise<RoleDto> {
    const role = await this.deps.roles.findById(input.id);
    if (!role) throw new NotFoundError("role not found");
    return toRoleDto(role);
  }
}
