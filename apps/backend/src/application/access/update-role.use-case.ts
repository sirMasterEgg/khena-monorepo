import type { RoleDto } from "@khena/shared";
import type { PermissionRepository } from "../../domain/access/permission.repository";
import { assertRoleEditable } from "../../domain/access/role";
import type { RoleRepository } from "../../domain/access/role.repository";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { toRoleDto } from "./access.mappers";
import { resolvePermissionIds } from "./role-permissions";

export interface UpdateRoleInput {
  id: string;
  name?: string;
  description?: string | null;
  permissions?: string[];
}

export class UpdateRoleUseCase implements UseCase<UpdateRoleInput, RoleDto> {
  readonly name = "access.role.update";

  constructor(
    private readonly deps: {
      roles: RoleRepository;
      permissions: PermissionRepository;
      uow: UnitOfWork;
    },
  ) {}

  async execute(input: UpdateRoleInput, ctx: ActionContext): Promise<RoleDto> {
    const existing = await this.deps.roles.findById(input.id);
    if (!existing) throw new NotFoundError("role not found");
    assertRoleEditable(existing);

    const name = input.name?.trim();
    if (name !== undefined) {
      if (name.length === 0) throw new BusinessRuleError("invalid role name");
      const sameName = await this.deps.roles.findByName(name);
      if (sameName && sameName.id !== existing.id) {
        throw new ConflictError("role name already exists");
      }
    }
    const permissionIds =
      input.permissions !== undefined
        ? await resolvePermissionIds(this.deps.permissions, input.permissions)
        : undefined;

    const role = await this.deps.uow.run(async (repos) => {
      const patch = {
        ...(name !== undefined ? { name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
      };
      if (Object.keys(patch).length > 0) await repos.roles.update(existing.id, patch, ctx.actor);
      if (permissionIds)
        await repos.roles.replacePermissions(existing.id, permissionIds, ctx.actor);
      return repos.roles.findById(existing.id);
    });
    if (!role) throw new Error("role missing after update");
    return toRoleDto(role);
  }
}
