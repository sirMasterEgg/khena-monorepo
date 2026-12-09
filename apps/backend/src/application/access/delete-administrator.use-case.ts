import type { AdministratorRepository } from "../../domain/access/administrator.repository";
import { BusinessRuleError, NotFoundError } from "../../domain/shared/errors";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export class DeleteAdministratorUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "access.administrator.delete";

  constructor(
    private readonly deps: { administrators: AdministratorRepository; uow: UnitOfWork },
  ) {}

  async execute(input: { id: string }, ctx: ActionContext): Promise<{ id: string }> {
    if (ctx.actor.kind === "admin" && ctx.actor.id === input.id) {
      throw new BusinessRuleError("cannot delete your own account");
    }
    const existing = await this.deps.administrators.findById(input.id);
    if (!existing) throw new NotFoundError("administrator not found");

    await this.deps.uow.run(async (repos) => {
      await repos.administrators.softDelete(existing.id, ctx.actor);
      // Data administrator tetap ada (soft delete) untuk jejak audit, tapi akun login-nya
      // dihapus permanen: sesinya langsung mati dan email-nya bisa dipakai admin baru.
      if (existing.authUserId) await repos.adminLogins.deleteLogin(existing.authUserId);
    });
    return { id: existing.id };
  }
}
