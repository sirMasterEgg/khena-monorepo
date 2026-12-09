import type { RoleDto } from "@khena/shared";
import type { PermissionRepository } from "../../domain/access/permission.repository";
import type { RoleRepository } from "../../domain/access/role.repository";
import { BusinessRuleError, ConflictError } from "../../domain/shared/errors";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { toRoleDto } from "./access.mappers";
import { resolvePermissionIds } from "./role-permissions";

export interface CreateRoleInput {
  name: string;
  description?: string | null;
  permissions: string[];
}

export class CreateRoleUseCase implements UseCase<CreateRoleInput, RoleDto> {
  readonly name = "access.role.create";

  constructor(
    private readonly deps: {
      roles: RoleRepository;
      permissions: PermissionRepository;
      uow: UnitOfWork;
    },
  ) {}

  async execute(input: CreateRoleInput, ctx: ActionContext): Promise<RoleDto> {
    const name = input.name.trim();
    if (name.length === 0) throw new BusinessRuleError("invalid role name");
    if (await this.deps.roles.findByName(name)) {
      throw new ConflictError("role name already exists");
    }
    const permissionIds = await resolvePermissionIds(this.deps.permissions, input.permissions);

    const role = await this.deps.uow.run(async (repos) => {
      const created = await repos.roles.create(
        { name, description: input.description ?? null },
        ctx.actor,
      );
      await repos.roles.replacePermissions(created.id, permissionIds, ctx.actor);
      return repos.roles.findById(created.id);
    });
    if (!role) throw new Error("role missing after create");
    return toRoleDto(role);
  }
}
