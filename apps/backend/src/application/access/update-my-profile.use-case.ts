import type { MeDto } from "@khena/shared";
import type { AdministratorRepository } from "../../domain/access/administrator.repository";
import type { PermissionRepository } from "../../domain/access/permission.repository";
import { BusinessRuleError, NotFoundError } from "../../domain/shared/errors";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { toMeDto } from "./access.mappers";

export interface UpdateMyProfileInput {
  /** Selalu dari sesi admin yang login, tidak pernah dari body request. */
  administratorId: string;
  name: string;
}

/** Admin mengubah profilnya sendiri (K37): hanya nama. Email dan role tidak bisa diubah di sini. */
export class UpdateMyProfileUseCase implements UseCase<UpdateMyProfileInput, MeDto> {
  readonly name = "access.profile.update";

  constructor(
    private readonly deps: {
      administrators: AdministratorRepository;
      permissions: PermissionRepository;
      uow: UnitOfWork;
    },
  ) {}

  async execute(input: UpdateMyProfileInput, ctx: ActionContext): Promise<MeDto> {
    const existing = await this.deps.administrators.findById(input.administratorId);
    if (!existing) throw new NotFoundError("administrator not found");
    const authUserId = existing.authUserId;
    if (!authUserId) throw new BusinessRuleError("administrator has no login");

    const updated = await this.deps.uow.run(async (repos) => {
      const row = await repos.administrators.update(existing.id, { name: input.name }, ctx.actor);
      await repos.adminLogins.updateProfile(authUserId, { name: input.name });
      return row;
    });
    const permissions = await this.deps.permissions.codesByRoleId(existing.role.id);
    return toMeDto({ administrator: { ...updated, role: existing.role }, permissions });
  }
}
