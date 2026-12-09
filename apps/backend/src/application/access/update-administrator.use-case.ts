import type { AdministratorDto } from "@khena/shared";
import { normalizeAdminEmail } from "../../domain/access/administrator";
import type {
  AdministratorPatch,
  AdministratorRepository,
} from "../../domain/access/administrator.repository";
import type { RoleRepository } from "../../domain/access/role.repository";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { PasswordHasher } from "../ports/password-hasher.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { toAdministratorDto } from "./access.mappers";

export interface UpdateAdministratorInput {
  id: string;
  name?: string;
  email?: string;
  password?: string;
  roleId?: string;
}

export class UpdateAdministratorUseCase
  implements UseCase<UpdateAdministratorInput, AdministratorDto>
{
  readonly name = "access.administrator.update";

  constructor(
    private readonly deps: {
      administrators: AdministratorRepository;
      roles: RoleRepository;
      hasher: PasswordHasher;
      uow: UnitOfWork;
    },
  ) {}

  async execute(input: UpdateAdministratorInput, ctx: ActionContext): Promise<AdministratorDto> {
    const existing = await this.deps.administrators.findById(input.id);
    if (!existing) throw new NotFoundError("administrator not found");
    const authUserId = existing.authUserId;
    if (!authUserId) throw new BusinessRuleError("administrator has no login");

    const email = input.email !== undefined ? normalizeAdminEmail(input.email) : undefined;
    if (email !== undefined && email !== existing.email) {
      const owner = await this.deps.administrators.findByEmail(email);
      if (owner && owner.id !== existing.id) throw new ConflictError("email already exists");
    }

    let role = existing.role;
    if (input.roleId !== undefined && input.roleId !== existing.roleId) {
      const found = await this.deps.roles.findById(input.roleId);
      if (!found) throw new NotFoundError("role not found");
      role = { id: found.id, name: found.name };
    }

    const patch: AdministratorPatch = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(email !== undefined ? { email } : {}),
      ...(input.roleId !== undefined ? { roleId: input.roleId } : {}),
    };
    // Hash di luar transaksi (argon2 sengaja lambat).
    const passwordHash =
      input.password !== undefined ? await this.deps.hasher.hash(input.password) : undefined;

    const updated = await this.deps.uow.run(async (repos) => {
      const row =
        Object.keys(patch).length > 0
          ? await repos.administrators.update(existing.id, patch, ctx.actor)
          : existing;
      await repos.adminLogins.updateProfile(authUserId, {
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.email !== undefined ? { email: patch.email } : {}),
      });
      if (passwordHash) {
        await repos.adminLogins.updatePassword(authUserId, passwordHash);
        // Password diganti admin lain: semua sesi admin itu diputus.
        await repos.adminLogins.deleteSessions(authUserId);
      }
      return row;
    });
    return toAdministratorDto(updated, role);
  }
}
