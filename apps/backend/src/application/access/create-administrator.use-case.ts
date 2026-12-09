import type { AdministratorDto } from "@khena/shared";
import { normalizeAdminEmail } from "../../domain/access/administrator";
import type { AdministratorRepository } from "../../domain/access/administrator.repository";
import type { RoleRepository } from "../../domain/access/role.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { PasswordHasher } from "../ports/password-hasher.port";
import type { UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { toAdministratorDto } from "./access.mappers";

export interface CreateAdministratorInput {
  name: string;
  email: string;
  password: string;
  roleId: string;
}

export class CreateAdministratorUseCase
  implements UseCase<CreateAdministratorInput, AdministratorDto>
{
  readonly name = "access.administrator.create";

  constructor(
    private readonly deps: {
      administrators: AdministratorRepository;
      roles: RoleRepository;
      hasher: PasswordHasher;
      uow: UnitOfWork;
    },
  ) {}

  async execute(input: CreateAdministratorInput, ctx: ActionContext): Promise<AdministratorDto> {
    const email = normalizeAdminEmail(input.email);
    if (await this.deps.administrators.findByEmail(email)) {
      throw new ConflictError("email already exists");
    }
    const role = await this.deps.roles.findById(input.roleId);
    if (!role) throw new NotFoundError("role not found");

    // Hash di luar transaksi: argon2 sengaja lambat, jangan menahan koneksi DB.
    const passwordHash = await this.deps.hasher.hash(input.password);

    const created = await this.deps.uow.run(async (repos) => {
      const authUserId = await repos.adminLogins.createLogin({
        name: input.name,
        email,
        passwordHash,
      });
      return repos.administrators.create(
        { name: input.name, email, roleId: role.id, authUserId },
        ctx.actor,
      );
    });
    return toAdministratorDto(created, role);
  }
}
