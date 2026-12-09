import type { AdministratorDto } from "@khena/shared";
import type {
  AdministratorListQuery,
  AdministratorRepository,
} from "../../domain/access/administrator.repository";
import type { Paginated } from "../../domain/shared/pagination";
import type { UseCase } from "../shared/use-case";
import { toAdministratorDto } from "./access.mappers";

export class ListAdministratorsUseCase
  implements UseCase<AdministratorListQuery, Paginated<AdministratorDto>>
{
  readonly name = "access.administrator.list";

  constructor(private readonly deps: { administrators: AdministratorRepository }) {}

  async execute(input: AdministratorListQuery): Promise<Paginated<AdministratorDto>> {
    const result = await this.deps.administrators.list(input);
    return { ...result, items: result.items.map((admin) => toAdministratorDto(admin, admin.role)) };
  }
}
