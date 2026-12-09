import type { AdministratorRepository } from "../../domain/access/administrator.repository";
import { assertRoleEditable } from "../../domain/access/role";
import type { RoleRepository } from "../../domain/access/role.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export class DeleteRoleUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "access.role.delete";

  constructor(
    private readonly deps: {
      roles: RoleRepository;
      administrators: AdministratorRepository;
      uow: UnitOfWork;
    },
  ) {}

  async execute(input: { id: string }, ctx: ActionContext): Promise<{ id: string }> {
    const role = await this.deps.roles.findById(input.id);
    if (!role) throw new NotFoundError("role not found");
    assertRoleEditable(role);
    if ((await this.deps.administrators.countByRoleId(role.id)) > 0) {
      throw new ConflictError("role is in use");
    }
    // Relasi permission ikut di-soft delete dalam transaksi yang sama (00 §5.3).
    await this.deps.uow.run(async (repos) => {
      await repos.roles.replacePermissions(role.id, [], ctx.actor);
      await repos.roles.softDelete(role.id, ctx.actor);
    });
    return { id: role.id };
  }
}
