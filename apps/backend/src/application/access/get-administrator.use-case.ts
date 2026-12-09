import type { AdministratorDto } from "@khena/shared";
import type { AdministratorRepository } from "../../domain/access/administrator.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { UseCase } from "../shared/use-case";
import { toAdministratorDto } from "./access.mappers";

export class GetAdministratorUseCase implements UseCase<{ id: string }, AdministratorDto> {
  readonly name = "access.administrator.get";

  constructor(private readonly deps: { administrators: AdministratorRepository }) {}

  async execute(input: { id: string }): Promise<AdministratorDto> {
    const administrator = await this.deps.administrators.findById(input.id);
    if (!administrator) throw new NotFoundError("administrator not found");
    return toAdministratorDto(administrator, administrator.role);
  }
}
